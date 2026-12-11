# Agri Connect Microservices Architecture

An agricultural platform consisting of a **Next.js 15** frontend, a **Node.js Express** API Gateway, and four dedicated **ASP.NET Core Web API** microservices.

---

## 🚀 Port Allocation Matrix

| Service | Folder | Technology | Port | Direct URL | Gateway Route |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Frontend UI** | `agri-ui` | Next.js 15 (React 19, Tailwind) | **3000** | `http://localhost:3000` | — |
| **API Gateway** | `api-gateway` | Node.js + Express + Proxy | **8085** | `http://localhost:8085` | `/health`, `/` |
| **Admin Service** | `admin service` | ASP.NET Core Web API (.NET 10) | **5001** | `http://localhost:5001` | `/api/admin/*` |
| **Farmer Service** | `farmer service` | ASP.NET Core Web API (.NET 10) | **5002** | `http://localhost:5002` | `/api/farmers/*` |
| **Officer Service** | `officer service` | ASP.NET Core Web API (.NET 10) | **5003** | `http://localhost:5003` | `/api/officers/*` |
| **Supplier Service**| `supplier service`| ASP.NET Core Web API (.NET 10) | **5004** | `http://localhost:5004` | `/api/suppliers/*` |

---

## ⚡ Quick Start (Run All Services)

### Docker Compose (all six components)

Install and start Docker Desktop, then open a terminal in the repository root. Ensure each backend has its local `.env` file, copied from that folder's `.env.example` and filled with its Supabase project URL and keys. These files are loaded by Compose at runtime and are not copied into the images. The Admin Service `.env.example` also lists optional farmer/supplier project keys for the admin overview.

```powershell
docker compose --parallel 1 up --build
```

Open the UI at **http://localhost:3000**. The gateway is at **http://localhost:8085**; the four backend services are also mapped to ports 5001–5004. Stop the containers with `Ctrl+C`, then run `docker compose down` to remove them. Supabase remains hosted externally; Compose does not create local databases. Stop any locally running project services first if their ports are already in use. If you have not created the service `.env` files yet, copy the corresponding templates before running Compose; Compose will report a missing env file otherwise.

The six service images and their build contexts are defined in `docker-compose.yml` and the component `Dockerfile`s. The gateway uses Docker service names to reach the backend containers, while the browser uses `localhost:8085`.
`--parallel 1` builds services one at a time, avoiding concurrent npm installs that can fail with `Exit handler never called` on resource-constrained Docker setups.

### Windows scripts (without Docker)

You can launch all services in separate terminal windows with a single command:

### Option A: Command Prompt / Windows Run
Double-click `start-all.bat` or run:
```cmd
.\start-all.bat
```

### Option B: PowerShell
```powershell
.\start-all.ps1
```

---

## 🛠️ Running Services Individually

### 1. Agri UI (Next.js Frontend)
```bash
cd "agri-ui"
npm install
npm run dev
```
> Running on: **http://localhost:3000**

---

### 2. API Gateway (Node.js)
```bash
cd "api-gateway"
npm ci
npm run dev
```
> Running on: **http://localhost:8085**

---

### 3. Admin Service (.NET Backend)
```bash
cd "admin service"
dotnet run --launch-profile http
```
> Running on: **http://localhost:5001**

---

### 4. Farmer Service (.NET Backend)
```bash
cd "farmer service"
dotnet run --launch-profile http
```
> Running on: **http://localhost:5002**

---

### 5. Officer Service (.NET Backend)
```bash
cd "officer service"
dotnet run --launch-profile http
```
> Running on: **http://localhost:5003**

---

### 6. Supplier Service (.NET Backend)
```bash
cd "supplier service"
dotnet run --launch-profile http
```
> Running on: **http://localhost:5004**

---

## Run from VS Code

Open the repository root folder in VS Code and install the recommended **C# Dev Kit** extension when prompted. The checked-in `.vscode/launch.json` provides Run and Debug configurations for each component:

- Agri UI
- API Gateway
- Admin Service
- Farmer Service
- Officer Service
- Supplier Service
- **Run Agri Connect (all services)** to launch all six together

Open **Run and Debug** (`Ctrl+Shift+D`), choose a configuration, and press **F5** (or click the green Run button). The .NET configurations build their project before launch; the Node configurations run `npm ci` only if that folder's `node_modules` is missing.

### Visual Studio

Open one of the four `.csproj` files and select its `http` launch profile next to the Start button. The existing profiles start the backend services on ports 5001–5004. For the Next.js UI and Node gateway, use Visual Studio's terminal with the npm commands below; use the `start-all` script to start the complete app outside the debugger.

### Configure Supabase

Before using database-backed features, copy the relevant `.env.example` files to `.env` (for the frontend, `.env.local`) and provide valid Supabase URLs and keys:

- `admin service/.env` — identity project keys; add farmer/supplier project keys too for the admin overview.
- `farmer service/.env`, `supplier service/.env`, `officer service/.env` — each service's Supabase URL and service-role key.
- `api-gateway/.env` — gateway port and backend URLs. The default is port **8085**.
- `agri-ui/.env.local` — `NEXT_PUBLIC_API_GATEWAY_URL`, normally `http://localhost:8085`.

Never commit `.env` files or service-role keys. They are excluded by `.gitignore`.

## Run individual components from a terminal

Run these commands from the repository root in PowerShell. Use `npm ci` once per Node folder, then use `npm run dev` on later starts.

### Agri UI

```powershell
Set-Location "agri-ui"
npm ci
npm run dev
```

### API Gateway

```powershell
Set-Location "api-gateway"
npm ci
npm run dev
```

### ASP.NET Core services

Run one command in a terminal for the service you want:

```powershell
dotnet run --project "admin service/AdminService.csproj" --launch-profile http
dotnet run --project "farmer service/FarmerService.csproj" --launch-profile http
dotnet run --project "officer service/OfficerService.csproj" --launch-profile http
dotnet run --project "supplier service/SupplierService.csproj" --launch-profile http
```

Each command runs until you stop it with `Ctrl+C`. For the complete system, use the VS Code compound configuration or one of the `start-all` scripts above.
