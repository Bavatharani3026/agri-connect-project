# Agri Connect: Architecture and Documentation Plan

This short plan is based on the source currently in the repository. Treat descriptions below as the implemented baseline unless marked **Recommendation**. The code uses Supabase through its REST API; the complete database schema and migrations are not included here, so confirm table columns, constraints, and RLS policies against the deployed Supabase projects before finalising the SRS.

## 1. System overview

Agri Connect connects farmers, suppliers, agricultural officers, and administrators. It supports farmer profiles, crop listings and marketplace orders, supply requests and quotations, supplier inventory and orders, officer review, and administration of platform accounts.

### Implemented technology and local ports

| Component | Technology | Local port | Responsibility |
|---|---|---:|---|
| Client | Next.js 15, React 19, TypeScript, Tailwind CSS | 3000 | Public pages, login/registration, role dashboards, marketplace |
| API Gateway | Node.js, Express, `http-proxy-middleware` | 8085 by default (`PORT` can override) | Browser API entry point, proxy routing, token verification |
| Admin Service | ASP.NET Core Web API, .NET 10 | 5001 | Login/registration, token verification, user administration and overview |
| Farmer Service | ASP.NET Core Web API, .NET 10 | 5002 | Farmer profiles, supply requests, crop listings and marketplace |
| Officer Service | ASP.NET Core Web API, .NET 10 | 5003 | Officer profile |
| Supplier Service | ASP.NET Core Web API, .NET 10 | 5004 | Supplier profiles, inventory, quotations and supplier orders |
| Persistence and identity | Supabase Auth, PostgreSQL exposed through PostgREST | Hosted | User authentication and service-owned application data |

**Port note:** `api-gateway/server.js` and `agri-ui/src/config.ts` default to port 8085; the current root `README.md` lists 5000 for the gateway. Resolve this discrepancy before using the README as deployment evidence.

### Whole-system architecture (current)

```mermaid
flowchart LR
  U[Farmers, suppliers, officers, admins] --> UI[Next.js client :3000]
  UI -->|REST/JSON| GW[Express API Gateway :8085]
  GW -->|login/register and verify token| ADM[Admin Service :5001]
  GW -->|/api/farmers/*| FARM[Farmer Service :5002]
  GW -->|/api/suppliers/*| SUP[Supplier Service :5004]
  GW -->|/api/officers/*| OFF[Officer Service :5003]
  GW -->|/api/admin/*| ADM
  ADM <-->|Auth API and platform_users| ADB[(Admin Supabase<br/>Auth + platform_users)]
  FARM <-->|PostgREST| FDB[(Farmer Supabase<br/>farmer_profiles, crop_listings,<br/>supply_requests, marketplace_orders)]
  SUP <-->|PostgREST| SDB[(Supplier Supabase<br/>supplier_profiles, supplier_inventory,<br/>quotations, orders)]
  OFF <-->|PostgREST| ODB[(Configured Supabase<br/>officer_profiles)]
  ADM -.->|Admin overview reads remote data| FDB
  ADM -.->|Admin overview reads remote data| SDB
```

For protected API calls, the gateway sends the bearer token to Admin Service `/api/auth/verify`. The service validates it with Supabase Auth, looks up the active `platform_users` record, and returns the user ID and role. The gateway forwards those values as `x-user-id` and `x-user-role` to the downstream service. Public marketplace GET requests are allowed through without a token; placing an order requires authentication.

## 2. Stakeholder views and dashboard functions

| Stakeholder | Current dashboard functions | Main service/API areas |
|---|---|---|
| Farmer | Maintain farm profile; create, edit, cancel supply requests; view supplier quotations and place supplier orders; manage crop listings; browse marketplace; place marketplace orders; view personal and incoming orders and update incoming order status. | Farmer Service `/api/farmers/*`; Supplier Service `/api/suppliers/*` |
| Supplier | Maintain business profile; manage inventory; view farmer supply requests and submit quotations; view orders and update order status; browse marketplace and view personal marketplace orders. | Supplier Service `/api/suppliers/*`; Farmer Service `/api/farmers/*` |
| Officer | Maintain officer profile; review supply requests and quotations and update their statuses. | Officer Service `/api/officers/profile`; Farmer and Supplier Service status/list endpoints |
| Administrator | View platform overview, user accounts, farmer/supplier profiles and orders; activate/deactivate accounts; create officer accounts. | Admin Service `/api/admin/*`, `/api/auth/*` |

### Farmer request path

```mermaid
flowchart LR
  F[Farmer] --> FD[Farmer dashboard]
  FD --> GW[API Gateway]
  GW -->|verify token| A[Admin Service]
  GW --> FS[Farmer Service]
  FS --> DB[(Farmer Supabase)]
  FD -->|quotes and supplier orders| SS[Supplier Service]
  SS --> SDB[(Supplier Supabase)]
```

### Supplier request path

```mermaid
flowchart LR
  S[Supplier] --> SD[Supplier dashboard]
  SD --> GW[API Gateway]
  GW -->|verify token| A[Admin Service]
  GW --> SS[Supplier Service]
  SS --> SDB[(Supplier Supabase)]
  SD -->|read farmer requests / marketplace| FS[Farmer Service]
  FS --> FDB[(Farmer Supabase)]
```

### Officer request path

```mermaid
flowchart LR
  O[Officer] --> OD[Officer dashboard]
  OD --> GW[API Gateway]
  GW -->|verify token| A[Admin Service]
  GW --> OS[Officer Service]
  OS --> ODB[(Configured Supabase<br/>officer_profiles)]
  OD -->|review requests| FS[Farmer Service]
  OD -->|review quotations| SS[Supplier Service]
```

### Administrator request path

```mermaid
flowchart LR
  AD[Admin dashboard] --> GW[API Gateway]
  GW -->|verify token| A[Admin Service]
  A --> ADB[(Admin Supabase<br/>Auth + platform_users)]
  A -.-> FDB[(Farmer Supabase)]
  A -.-> SDB[(Supplier Supabase)]
  A --> GW -->|response| AD
```

## 3. Services, APIs, and data ownership

| Service | Main API capabilities in code | Data area |
|---|---|---|
| Admin | `/api/auth/login`, `/api/auth/register`, `/api/auth/verify`; `/api/admin/users`, account status, overview, officer creation | Supabase Auth and `platform_users`; overview also reads farmer and supplier data |
| Farmer | Profile; supply request CRUD/cancel/status; crop-listing CRUD; public marketplace browse/detail; marketplace order creation and status/views | `farmer_profiles`, `supply_requests`, `crop_listings`, `marketplace_orders` |
| Supplier | Profile; inventory CRUD; quotation list/create/status; supplier order creation/list/status | `supplier_profiles`, `supplier_inventory`, `quotations`, `orders` |
| Officer | Profile read/update | `officer_profiles` |
| Gateway | Health checks; proxies auth/admin/farmer/officer/supplier paths; verifies tokens for protected paths | No application database |

The Admin Service configuration explicitly treats farmer and supplier Supabase projects as separate. The Officer Service also reads/writes `officer_profiles` through its configured Supabase connection. Profile and order references crossing project boundaries are application IDs, not cross-database foreign keys; document the actual ID relationships and integrity rules from the deployed schema.

**Recommendation:** Keep these bounded service responsibilities, but avoid having Admin Service query other services' databases directly. For a production-quality design, have it call their documented APIs or provide a dedicated reporting/read-model interface. Add pagination and filtering for list/overview endpoints and define versioned API contracts (for example, OpenAPI).

### Logical data relationships (inferred from service queries/payloads)

The lines show ID references used by the application, not verified database foreign-key constraints. Validate them against the real Supabase schema.

```mermaid
flowchart LR
  PU[platform_users<br/>admin project]
  FP[farmer_profiles]
  SR[supply_requests]
  CL[crop_listings]
  MO[marketplace_orders]
  SP[supplier_profiles]
  SI[supplier_inventory]
  Q[quotations]
  SO[orders]
  OP[officer_profiles]
  PU -. user_id .-> FP
  PU -. user_id .-> SP
  PU -. user_id .-> OP
  FP -. farmer_id .-> SR
  FP -. farmer_id .-> CL
  CL -. crop_listing_id .-> MO
  PU -. buyer_id .-> MO
  SP -. supplier_id .-> SI
  SP -. supplier_id .-> Q
  SR -. supply_request_id .-> Q
  Q -. quotation_id .-> SO
```

### Example workflow: supply request to supplier order

```mermaid
sequenceDiagram
  actor Farmer
  actor Supplier
  participant UI as Next.js
  participant GW as API Gateway
  participant ADM as Admin Service
  participant ADB as Admin Supabase
  participant FS as Farmer Service
  participant SS as Supplier Service
  participant FDB as Farmer Supabase
  participant SDB as Supplier Supabase
  Farmer->>UI: Create supply request
  UI->>GW: POST /api/farmers/supply-requests (Bearer token)
  GW->>ADM: Verify bearer token
  ADM->>ADB: Validate token and read active platform user
  ADB-->>ADM: User ID and role
  ADM-->>GW: Verification result
  GW->>FS: Forward request with user ID/role
  FS->>FDB: Insert supply request
  Supplier->>UI: View requests and submit quotation
  UI->>GW: POST /api/suppliers/quotations
  GW->>ADM: Verify bearer token
  ADM->>ADB: Validate token and read active platform user
  ADB-->>ADM: User ID and role
  ADM-->>GW: Verification result
  GW->>SS: Forward request with user ID/role
  SS->>SDB: Insert quotation
  Farmer->>UI: Select quotation and enter delivery address
  UI->>GW: POST /api/suppliers/orders
  GW->>ADM: Verify bearer token
  ADM->>ADB: Validate token and read active platform user
  ADB-->>ADM: User ID and role
  ADM-->>GW: Verification result
  GW->>SS: Forward request with user ID/role
  SS->>SDB: Mark quotation selected and create order
  SS-->>UI: Order result
```

## 4. Architecture choice and justification

The project is a small **service-oriented architecture (SOA) with microservice-style deployable services**, an API Gateway, and database ownership split by domain. The UI consumes HTTP/JSON APIs; services integrate synchronously with each other or Supabase. There is no message broker or asynchronous event workflow in the current code.

| Consideration | Justification and trade-off |
|---|---|
| Performance | The gateway centralises routing and independent services can be scaled by workload. Each gateway verification adds an Admin Service/Supabase call, and cross-service screens add network hops; Supabase and sequential remote reads can dominate latency. Measure end-to-end response times, paginate list APIs, index filter/join columns, and cache only safe read data if measurements justify it. |
| Maintainability | Farmer, supplier, officer, and admin capabilities are separated into understandable business areas and can evolve independently. Separate data projects reduce direct ownership conflicts. Conversely, duplicated Supabase HTTP/JSON code, cross-service queries, and shared identity IDs add operational and integration complexity; use consistent validation/error contracts and automated service/API tests. |
| Emerging technologies | REST/JSON and explicit service boundaries allow later adoption of containers, cloud deployment, generated clients, tracing, or asynchronous events without replacing the UI domain model. Do not add a broker or AI features without a demonstrated need; event-driven order/quotation updates could be considered if asynchronous workflows or scale become requirements. |
| Suitability | This is more modular than a single monolith and supports distinct stakeholder workflows. For a coursework-scale system, keep the current number of services rather than splitting them further; the extra deployment and debugging burden of microservices is a real trade-off. |

## 5. Requirements to expand into the assessed SRS

Use the following as a starting point, then add numbered, testable requirements, actors, preconditions, main/alternate flows, and acceptance criteria:

**Functional requirements**

1. Register farmer/supplier accounts, authenticate users, validate active accounts, and route each role to its permitted dashboard.
2. Let farmers maintain profiles, manage crop listings and supply requests, review quotations, create supplier orders, and transact in the crop marketplace.
3. Let suppliers maintain profiles and inventory, respond to farmer supply requests with quotations, and process supplier/marketplace orders.
4. Let officers review requests and quotations and update their statuses.
5. Let administrators review platform activity, manage account status, and create officer accounts.
6. Provide public browsing of available crop listings and authenticated marketplace order placement.

**Quality requirements and evidence to specify**

- **Security:** TLS in deployment; server-side role/ownership checks on every protected operation; restricted production CORS; secrets held outside source control; RLS and least-privilege database access; safe handling of stored tokens and personal data.
- **Performance:** Agree a demo workload and measurable response-time targets; measure browser-to-database flows separately from service-only timings.
- **Reliability:** Define expected behaviour for unavailable services, invalid/expired tokens, database errors, and duplicate submissions; use health checks and actionable error messages.
- **Maintainability:** Document endpoint request/response schemas, validation rules, ownership, database migrations, configuration, and tests; keep service boundaries and naming consistent.
- **Usability/accessibility:** Test role navigation, validation, loading/error/empty states, keyboard use, and responsive layouts.

The code currently stores the bearer token and user details in browser `localStorage`, and the gateway has permissive development CORS behavior. Treat these as implementation facts and discuss mitigations in the security section; do not describe them as production controls.

## 6. Diagrams and report/demo checklist

Use the diagrams above as the baseline for the system context, stakeholder/service views, logical data relationships, and one end-to-end workflow. For the design submission, add a login sequence diagram and a formal ERD validated against Supabase. Label all diagrams as **current** or **proposed**.

For the four assessment deliverables:

- **SRS:** Introduce the problem, scope, actors, functional requirements, measurable non-functional requirements, constraints, assumptions, and acceptance criteria. Justify SOA using the performance/maintainability/technology trade-offs in Section 4.
- **Service-oriented design:** Include the overall and stakeholder diagrams, service contracts, data ownership/relationships, authentication flow, and failure paths. Explain the current admin cross-database reporting coupling and any proposed improvement.
- **Application and Git evidence:** Link to the repository; demonstrate the actual client, gateway, four services, configuration, API calls, persistence, and validation. Clearly identify implemented versus planned functions.
- **Demonstration:** Prepare non-sensitive sample accounts/data for each role; show login, a farmer-to-supplier request/quotation/order flow, marketplace listing/order flow, officer review, and admin controls. Confirm all services and Supabase configurations work before presenting.
- **Individual reflection (500–750 words):** Each member should identify their own commits/features, explain a specific challenge and how it was resolved, connect decisions to LO1–LO4 concepts, and critically discuss limitations and what they would improve.

**Code references:** `agri-ui/src/app/dashboard/`, `api-gateway/server.js`, each service's `Program.cs`, `fix-supabase-permissions.sql`, and `README.md`.
