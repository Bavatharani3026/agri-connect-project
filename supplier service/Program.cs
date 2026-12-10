using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddHttpClient();
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod();
    });
});

var app = builder.Build();
app.UseCors();

// --- Load .env file if present ---
var envPath = Path.Combine(Directory.GetCurrentDirectory(), ".env");
if (!File.Exists(envPath))
{
    envPath = Path.Combine(AppContext.BaseDirectory, ".env");
}
if (File.Exists(envPath))
{
    foreach (var line in File.ReadAllLines(envPath))
    {
        var trimmed = line.Trim();
        if (string.IsNullOrEmpty(trimmed) || trimmed.StartsWith('#')) continue;
        var parts = trimmed.Split('=', 2);
        if (parts.Length == 2)
        {
            Environment.SetEnvironmentVariable(parts[0].Trim(), parts[1].Trim());
        }
    }
}

var supabaseUrl = Environment.GetEnvironmentVariable("NEXT_PUBLIC_SUPABASE_URL")
    ?? app.Configuration["Supabase:Url"]
    ?? "https://mklhvafsslujhycxivkp.supabase.co";
var serviceRoleKey = Environment.GetEnvironmentVariable("SUPABASE_SERVICE_ROLE_KEY")
    ?? app.Configuration["Supabase:ServiceRoleKey"]
    ?? "";

var jsonOpts = new JsonSerializerOptions { PropertyNameCaseInsensitive = true };

// Helper: Resolve supplier_profiles.id for authenticated user_id (creates minimal profile if needed)
async Task<(string? supplierId, string? error)> GetOrCreateSupplierIdAsync(HttpClient http, string userId)
{
    var getReq = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/supplier_profiles?user_id=eq.{userId}&select=id");
    getReq.Headers.Add("apikey", serviceRoleKey);
    getReq.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var getResp = await http.SendAsync(getReq);
    var getBody = await getResp.Content.ReadAsStringAsync();
    if (!getResp.IsSuccessStatusCode)
        return (null, getBody);

    var existing = JsonSerializer.Deserialize<SupplierProfile[]>(getBody, jsonOpts);
    if (existing is { Length: > 0 } && !string.IsNullOrEmpty(existing[0].Id))
        return (existing[0].Id, null);

    var createReq = new HttpRequestMessage(HttpMethod.Post, $"{supabaseUrl}/rest/v1/supplier_profiles")
    {
        Content = new StringContent(JsonSerializer.Serialize(new { user_id = userId, business_name = "My Supplier Business" }), Encoding.UTF8, "application/json")
    };
    createReq.Headers.Add("apikey", serviceRoleKey);
    createReq.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
    createReq.Headers.Add("Prefer", "return=representation");

    var createResp = await http.SendAsync(createReq);
    var createBody = await createResp.Content.ReadAsStringAsync();
    if (!createResp.IsSuccessStatusCode)
        return (null, createBody);

    var created = JsonSerializer.Deserialize<SupplierProfile[]>(createBody, jsonOpts);
    return (created?.FirstOrDefault()?.Id, null);
}

// ----------------------------------------------------------------
// Health endpoints
// ----------------------------------------------------------------
app.MapGet("/", () => Results.Ok(new
{
    service = "Supplier Service",
    status = "Healthy",
    port = 5004,
    timestamp = DateTime.UtcNow
}));

app.MapGet("/api/suppliers/health", () => Results.Ok(new
{
    service = "Supplier Service",
    status = "Healthy"
}));

// ----------------------------------------------------------------
// Profile endpoints
// ----------------------------------------------------------------
app.MapGet("/api/suppliers/profile", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var http = factory.CreateClient();
    var req = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/supplier_profiles?user_id=eq.{userId}&select=*");
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();

    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Database error: {body}" }, statusCode: (int)resp.StatusCode);

    var profiles = JsonSerializer.Deserialize<SupplierProfile[]>(body, jsonOpts);
    return Results.Ok(new { success = true, profile = profiles?.FirstOrDefault() });
});

app.MapPut("/api/suppliers/profile", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var input = await JsonSerializer.DeserializeAsync<SupplierProfileRequest>(ctx.Request.Body, jsonOpts);
    if (input is null || string.IsNullOrWhiteSpace(input.BusinessName))
        return Results.BadRequest(new { success = false, message = "business_name is required" });

    var payload = JsonSerializer.Serialize(new
    {
        user_id = userId,
        business_name = input.BusinessName,
        business_address = input.BusinessAddress,
        business_registration_number = input.BusinessRegistrationNumber,
        contact_person = input.ContactPerson
    });

    var http = factory.CreateClient();
    var req = new HttpRequestMessage(HttpMethod.Post, $"{supabaseUrl}/rest/v1/supplier_profiles?on_conflict=user_id")
    {
        Content = new StringContent(payload, Encoding.UTF8, "application/json")
    };
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
    req.Headers.Add("Prefer", "resolution=merge-duplicates,return=representation");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();

    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Failed to save profile: {body}" }, statusCode: (int)resp.StatusCode);

    var saved = JsonSerializer.Deserialize<SupplierProfile[]>(body, jsonOpts);
    return Results.Ok(new { success = true, message = "Supplier profile updated", profile = saved?.FirstOrDefault() });
});

// ----------------------------------------------------------------
// Supplier Inventory endpoints
// ----------------------------------------------------------------
app.MapGet("/api/suppliers/inventory", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var http = factory.CreateClient();
    var (supplierId, err) = await GetOrCreateSupplierIdAsync(http, userId);
    if (supplierId is null)
        return Results.Json(new { success = false, message = $"Supplier profile error: {err}" }, statusCode: 500);

    var req = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/supplier_inventory?supplier_id=eq.{supplierId}&order=created_at.desc&select=*");
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Database error: {body}" }, statusCode: (int)resp.StatusCode);

    var items = JsonSerializer.Deserialize<SupplierInventoryItem[]>(body, jsonOpts);
    return Results.Ok(new { success = true, items = items ?? [] });
});

app.MapPost("/api/suppliers/inventory", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var input = await JsonSerializer.DeserializeAsync<SupplierInventoryInput>(ctx.Request.Body, jsonOpts);
    if (input is null)
        return Results.BadRequest(new { success = false, message = "Invalid request body" });

    var http = factory.CreateClient();
    var (supplierId, err) = await GetOrCreateSupplierIdAsync(http, userId);
    if (supplierId is null)
        return Results.Json(new { success = false, message = $"Supplier profile error: {err}" }, statusCode: 500);

    var payload = JsonSerializer.Serialize(new
    {
        supplier_id = supplierId,
        product_name = input.ProductName,
        category = input.Category,
        description = input.Description,
        available_quantity = input.AvailableQuantity,
        quantity_unit = input.QuantityUnit,
        price_per_unit = input.PricePerUnit,
        image_url = input.ImageUrl,
        status = string.IsNullOrWhiteSpace(input.Status) ? "available" : input.Status
    });

    var req = new HttpRequestMessage(HttpMethod.Post, $"{supabaseUrl}/rest/v1/supplier_inventory")
    {
        Content = new StringContent(payload, Encoding.UTF8, "application/json")
    };
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
    req.Headers.Add("Prefer", "return=representation");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Failed to add product: {body}" }, statusCode: (int)resp.StatusCode);

    var created = JsonSerializer.Deserialize<SupplierInventoryItem[]>(body, jsonOpts);
    return Results.Ok(new { success = true, item = created?.FirstOrDefault() });
});

app.MapPut("/api/suppliers/inventory/{id}", async (string id, HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var input = await JsonSerializer.DeserializeAsync<SupplierInventoryInput>(ctx.Request.Body, jsonOpts);
    if (input is null)
        return Results.BadRequest(new { success = false, message = "Invalid request body" });

    var http = factory.CreateClient();
    var (supplierId, err) = await GetOrCreateSupplierIdAsync(http, userId);
    if (supplierId is null)
        return Results.Json(new { success = false, message = $"Supplier profile error: {err}" }, statusCode: 500);

    var payload = JsonSerializer.Serialize(new
    {
        product_name = input.ProductName,
        category = input.Category,
        description = input.Description,
        available_quantity = input.AvailableQuantity,
        quantity_unit = input.QuantityUnit,
        price_per_unit = input.PricePerUnit,
        image_url = input.ImageUrl,
        status = string.IsNullOrWhiteSpace(input.Status) ? "available" : input.Status
    });

    var req = new HttpRequestMessage(HttpMethod.Patch,
        $"{supabaseUrl}/rest/v1/supplier_inventory?id=eq.{id}&supplier_id=eq.{supplierId}")
    {
        Content = new StringContent(payload, Encoding.UTF8, "application/json")
    };
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
    req.Headers.Add("Prefer", "return=representation");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Failed to update product: {body}" }, statusCode: (int)resp.StatusCode);

    var updated = JsonSerializer.Deserialize<SupplierInventoryItem[]>(body, jsonOpts);
    return Results.Ok(new { success = true, item = updated?.FirstOrDefault() });
});

app.MapDelete("/api/suppliers/inventory/{id}", async (string id, HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var http = factory.CreateClient();
    var (supplierId, err) = await GetOrCreateSupplierIdAsync(http, userId);
    if (supplierId is null)
        return Results.Json(new { success = false, message = $"Supplier profile error: {err}" }, statusCode: 500);

    var req = new HttpRequestMessage(HttpMethod.Delete,
        $"{supabaseUrl}/rest/v1/supplier_inventory?id=eq.{id}&supplier_id=eq.{supplierId}");
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Failed to delete product: {body}" }, statusCode: (int)resp.StatusCode);

    return Results.Ok(new { success = true });
});

// ----------------------------------------------------------------
// Quotations endpoints
// ----------------------------------------------------------------
app.MapGet("/api/suppliers/all-quotations", async (IHttpClientFactory factory) =>
{
    var http = factory.CreateClient();
    var req = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/quotations?order=created_at.desc&select=*");
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Database error: {body}" }, statusCode: (int)resp.StatusCode);

    var items = JsonSerializer.Deserialize<Quotation[]>(body, jsonOpts);
    return Results.Ok(new { success = true, quotations = items ?? [] });
});

app.MapPost("/api/suppliers/quotations/{id}/status", async (string id, HttpContext ctx, IHttpClientFactory factory) =>
{
    var input = await JsonSerializer.DeserializeAsync<StatusUpdateInput>(ctx.Request.Body, jsonOpts);
    var status = input?.Status?.ToLowerInvariant();
    if (status != "under_review" && status != "approved" && status != "rejected")
        return Results.BadRequest(new { success = false, message = "Status must be 'under_review', 'approved', or 'rejected'" });

    var http = factory.CreateClient();
    var req = new HttpRequestMessage(HttpMethod.Patch,
        $"{supabaseUrl}/rest/v1/quotations?id=eq.{id}")
    {
        Content = new StringContent(JsonSerializer.Serialize(new { status }), Encoding.UTF8, "application/json")
    };
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
    req.Headers.Add("Prefer", "return=representation");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Failed to update quotation status: {body}" }, statusCode: (int)resp.StatusCode);

    var updated = JsonSerializer.Deserialize<Quotation[]>(body, jsonOpts);
    return Results.Ok(new { success = true, quotation = updated?.FirstOrDefault() });
});

app.MapGet("/api/suppliers/quotations", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var http = factory.CreateClient();
    var (supplierId, err) = await GetOrCreateSupplierIdAsync(http, userId);
    if (supplierId is null)
        return Results.Json(new { success = false, message = $"Supplier profile error: {err}" }, statusCode: 500);

    var req = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/quotations?supplier_id=eq.{supplierId}&order=created_at.desc&select=*");
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Database error: {body}" }, statusCode: (int)resp.StatusCode);

    var items = JsonSerializer.Deserialize<Quotation[]>(body, jsonOpts);
    return Results.Ok(new { success = true, quotations = items ?? [] });
});

app.MapPost("/api/suppliers/quotations", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var input = await JsonSerializer.DeserializeAsync<QuotationInput>(ctx.Request.Body, jsonOpts);
    if (input is null)
        return Results.BadRequest(new { success = false, message = "Invalid request body" });

    var http = factory.CreateClient();
    var (supplierId, err) = await GetOrCreateSupplierIdAsync(http, userId);
    if (supplierId is null)
        return Results.Json(new { success = false, message = $"Supplier profile error: {err}" }, statusCode: 500);

    var payload = JsonSerializer.Serialize(new
    {
        supplier_id = supplierId,
        supply_request_id = input.SupplyRequestId,
        farmer_id = input.FarmerId,
        product_name = input.ProductName,
        quantity = input.Quantity,
        quantity_unit = input.QuantityUnit,
        unit_price = input.UnitPrice,
        delivery_fee = input.DeliveryFee,
        estimated_delivery_days = input.EstimatedDeliveryDays,
        description = input.Description,
        valid_until = string.IsNullOrWhiteSpace(input.ValidUntil) ? null : input.ValidUntil,
        status = "submitted"
    });

    var req = new HttpRequestMessage(HttpMethod.Post, $"{supabaseUrl}/rest/v1/quotations")
    {
        Content = new StringContent(payload, Encoding.UTF8, "application/json")
    };
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
    req.Headers.Add("Prefer", "return=representation");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Failed to submit quotation: {body}" }, statusCode: (int)resp.StatusCode);

    var created = JsonSerializer.Deserialize<Quotation[]>(body, jsonOpts);
    return Results.Ok(new { success = true, quotation = created?.FirstOrDefault() });
});

app.Run();

// ----------------------------------------------------------------
// DTOs
// ----------------------------------------------------------------
record SupplierProfileRequest(
    [property: JsonPropertyName("business_name")] string? BusinessName,
    [property: JsonPropertyName("business_address")] string? BusinessAddress,
    [property: JsonPropertyName("business_registration_number")] string? BusinessRegistrationNumber,
    [property: JsonPropertyName("contact_person")] string? ContactPerson
);

class SupplierProfile
{
    [JsonPropertyName("id")] public string? Id { get; set; }
    [JsonPropertyName("user_id")] public string? UserId { get; set; }
    [JsonPropertyName("business_name")] public string? BusinessName { get; set; }
    [JsonPropertyName("business_address")] public string? BusinessAddress { get; set; }
    [JsonPropertyName("business_registration_number")] public string? BusinessRegistrationNumber { get; set; }
    [JsonPropertyName("contact_person")] public string? ContactPerson { get; set; }
}

record SupplierInventoryInput(
    [property: JsonPropertyName("product_name")] string ProductName,
    [property: JsonPropertyName("category")] string Category,
    [property: JsonPropertyName("description")] string? Description,
    [property: JsonPropertyName("available_quantity")] decimal AvailableQuantity,
    [property: JsonPropertyName("quantity_unit")] string QuantityUnit,
    [property: JsonPropertyName("price_per_unit")] decimal PricePerUnit,
    [property: JsonPropertyName("image_url")] string? ImageUrl,
    [property: JsonPropertyName("status")] string? Status
);

class SupplierInventoryItem
{
    [JsonPropertyName("id")] public string? Id { get; set; }
    [JsonPropertyName("supplier_id")] public string? SupplierId { get; set; }
    [JsonPropertyName("product_name")] public string? ProductName { get; set; }
    [JsonPropertyName("category")] public string? Category { get; set; }
    [JsonPropertyName("description")] public string? Description { get; set; }
    [JsonPropertyName("available_quantity")] public decimal AvailableQuantity { get; set; }
    [JsonPropertyName("quantity_unit")] public string? QuantityUnit { get; set; }
    [JsonPropertyName("price_per_unit")] public decimal PricePerUnit { get; set; }
    [JsonPropertyName("image_url")] public string? ImageUrl { get; set; }
    [JsonPropertyName("status")] public string? Status { get; set; }
}

record QuotationInput(
    [property: JsonPropertyName("supply_request_id")] string SupplyRequestId,
    [property: JsonPropertyName("farmer_id")] string FarmerId,
    [property: JsonPropertyName("product_name")] string ProductName,
    [property: JsonPropertyName("quantity")] decimal Quantity,
    [property: JsonPropertyName("quantity_unit")] string QuantityUnit,
    [property: JsonPropertyName("unit_price")] decimal UnitPrice,
    [property: JsonPropertyName("delivery_fee")] decimal DeliveryFee,
    [property: JsonPropertyName("estimated_delivery_days")] int? EstimatedDeliveryDays,
    [property: JsonPropertyName("description")] string? Description,
    [property: JsonPropertyName("valid_until")] string? ValidUntil
);

class Quotation
{
    [JsonPropertyName("id")] public string? Id { get; set; }
    [JsonPropertyName("supplier_id")] public string? SupplierId { get; set; }
    [JsonPropertyName("supply_request_id")] public string? SupplyRequestId { get; set; }
    [JsonPropertyName("farmer_id")] public string? FarmerId { get; set; }
    [JsonPropertyName("product_name")] public string? ProductName { get; set; }
    [JsonPropertyName("quantity")] public decimal Quantity { get; set; }
    [JsonPropertyName("quantity_unit")] public string? QuantityUnit { get; set; }
    [JsonPropertyName("unit_price")] public decimal UnitPrice { get; set; }
    [JsonPropertyName("delivery_fee")] public decimal DeliveryFee { get; set; }
    [JsonPropertyName("total_amount")] public decimal? TotalAmount { get; set; }
    [JsonPropertyName("estimated_delivery_days")] public int? EstimatedDeliveryDays { get; set; }
    [JsonPropertyName("description")] public string? Description { get; set; }
    [JsonPropertyName("status")] public string? Status { get; set; }
    [JsonPropertyName("valid_until")] public string? ValidUntil { get; set; }
}

record StatusUpdateInput(
    [property: JsonPropertyName("status")] string? Status
);
