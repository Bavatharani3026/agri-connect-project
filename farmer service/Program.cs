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
    ?? "https://rvvnvhlsxgnnsjnwogpr.supabase.co";
var serviceRoleKey = Environment.GetEnvironmentVariable("SUPABASE_SERVICE_ROLE_KEY")
    ?? app.Configuration["Supabase:ServiceRoleKey"]
    ?? "";

var jsonOpts = new JsonSerializerOptions { PropertyNameCaseInsensitive = true };

// Helper: Resolve farmer_profiles.id for authenticated user_id (creates minimal profile if needed)
async Task<(string? farmerId, string? error)> GetOrCreateFarmerIdAsync(HttpClient http, string userId)
{
    var getReq = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/farmer_profiles?user_id=eq.{userId}&select=id");
    getReq.Headers.Add("apikey", serviceRoleKey);
    getReq.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var getResp = await http.SendAsync(getReq);
    var getBody = await getResp.Content.ReadAsStringAsync();
    if (!getResp.IsSuccessStatusCode)
        return (null, getBody);

    var existing = JsonSerializer.Deserialize<FarmerProfile[]>(getBody, jsonOpts);
    if (existing is { Length: > 0 } && !string.IsNullOrEmpty(existing[0].Id))
        return (existing[0].Id, null);

    var createReq = new HttpRequestMessage(HttpMethod.Post, $"{supabaseUrl}/rest/v1/farmer_profiles")
    {
        Content = new StringContent(JsonSerializer.Serialize(new { user_id = userId }), Encoding.UTF8, "application/json")
    };
    createReq.Headers.Add("apikey", serviceRoleKey);
    createReq.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
    createReq.Headers.Add("Prefer", "return=representation");

    var createResp = await http.SendAsync(createReq);
    var createBody = await createResp.Content.ReadAsStringAsync();
    if (!createResp.IsSuccessStatusCode)
        return (null, createBody);

    var created = JsonSerializer.Deserialize<FarmerProfile[]>(createBody, jsonOpts);
    return (created?.FirstOrDefault()?.Id, null);
}

// ----------------------------------------------------------------
// Health endpoints
// ----------------------------------------------------------------
app.MapGet("/", () => Results.Ok(new
{
    service = "Farmer Service",
    status = "Healthy",
    port = 5002,
    timestamp = DateTime.UtcNow
}));

app.MapGet("/api/farmers/health", () => Results.Ok(new
{
    service = "Farmer Service",
    status = "Healthy"
}));

// ----------------------------------------------------------------
// Profile endpoints
// ----------------------------------------------------------------
app.MapGet("/api/farmers/profile", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var http = factory.CreateClient();
    var req = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/farmer_profiles?user_id=eq.{userId}&select=*");
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();

    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Database error: {body}" }, statusCode: (int)resp.StatusCode);

    var profiles = JsonSerializer.Deserialize<FarmerProfile[]>(body, jsonOpts);
    return Results.Ok(new { success = true, profile = profiles?.FirstOrDefault() });
});

app.MapPut("/api/farmers/profile", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var input = await JsonSerializer.DeserializeAsync<FarmerProfileRequest>(ctx.Request.Body, jsonOpts);
    if (input is null)
        return Results.BadRequest(new { success = false, message = "Invalid request body" });

    var payload = JsonSerializer.Serialize(new
    {
        user_id = userId,
        farm_name = input.FarmName,
        farm_location = input.FarmLocation,
        farm_size = input.FarmSize,
        farm_size_unit = string.IsNullOrWhiteSpace(input.FarmSizeUnit) ? "acres" : input.FarmSizeUnit
    });

    var http = factory.CreateClient();
    var req = new HttpRequestMessage(HttpMethod.Post, $"{supabaseUrl}/rest/v1/farmer_profiles?on_conflict=user_id")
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

    var saved = JsonSerializer.Deserialize<FarmerProfile[]>(body, jsonOpts);
    return Results.Ok(new { success = true, message = "Farmer profile updated", profile = saved?.FirstOrDefault() });
});

// ----------------------------------------------------------------
// Supply Requests endpoints
// ----------------------------------------------------------------
app.MapGet("/api/farmers/all-supply-requests", async (IHttpClientFactory factory) =>
{
    var http = factory.CreateClient();
    var req = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/supply_requests?status=neq.cancelled&order=created_at.desc&select=*");
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Database error: {body}" }, statusCode: (int)resp.StatusCode);

    var items = JsonSerializer.Deserialize<SupplyRequest[]>(body, jsonOpts);
    return Results.Ok(new { success = true, requests = items ?? [] });
});

app.MapPost("/api/farmers/supply-requests/{id}/status", async (string id, HttpContext ctx, IHttpClientFactory factory) =>
{
    var input = await JsonSerializer.DeserializeAsync<StatusUpdateInput>(ctx.Request.Body, jsonOpts);
    var status = input?.Status?.ToLowerInvariant();
    if (status != "approved" && status != "rejected")
        return Results.BadRequest(new { success = false, message = "Status must be 'approved' or 'rejected'" });

    var http = factory.CreateClient();
    var req = new HttpRequestMessage(HttpMethod.Patch,
        $"{supabaseUrl}/rest/v1/supply_requests?id=eq.{id}")
    {
        Content = new StringContent(JsonSerializer.Serialize(new { status }), Encoding.UTF8, "application/json")
    };
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
    req.Headers.Add("Prefer", "return=representation");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Failed to update status: {body}" }, statusCode: (int)resp.StatusCode);

    var updated = JsonSerializer.Deserialize<SupplyRequest[]>(body, jsonOpts);
    return Results.Ok(new { success = true, request = updated?.FirstOrDefault() });
});

app.MapGet("/api/farmers/supply-requests", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var http = factory.CreateClient();
    var (farmerId, err) = await GetOrCreateFarmerIdAsync(http, userId);
    if (farmerId is null)
        return Results.Json(new { success = false, message = $"Farmer profile error: {err}" }, statusCode: 500);

    var req = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/supply_requests?farmer_id=eq.{farmerId}&order=created_at.desc&select=*");
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Database error: {body}" }, statusCode: (int)resp.StatusCode);

    var items = JsonSerializer.Deserialize<SupplyRequest[]>(body, jsonOpts);
    return Results.Ok(new { success = true, requests = items ?? [] });
});

app.MapPost("/api/farmers/supply-requests", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var input = await JsonSerializer.DeserializeAsync<SupplyRequestInput>(ctx.Request.Body, jsonOpts);
    if (input is null)
        return Results.BadRequest(new { success = false, message = "Invalid request body" });

    var http = factory.CreateClient();
    var (farmerId, err) = await GetOrCreateFarmerIdAsync(http, userId);
    if (farmerId is null)
        return Results.Json(new { success = false, message = $"Farmer profile error: {err}" }, statusCode: 500);

    var payload = JsonSerializer.Serialize(new
    {
        farmer_id = farmerId,
        item_name = input.ItemName,
        category = input.Category,
        quantity = input.Quantity,
        quantity_unit = input.QuantityUnit,
        delivery_location = input.DeliveryLocation,
        preferred_date = input.PreferredDate,
        description = input.Description,
        status = "pending"
    });

    var req = new HttpRequestMessage(HttpMethod.Post, $"{supabaseUrl}/rest/v1/supply_requests")
    {
        Content = new StringContent(payload, Encoding.UTF8, "application/json")
    };
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
    req.Headers.Add("Prefer", "return=representation");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Failed to create request: {body}" }, statusCode: (int)resp.StatusCode);

    var created = JsonSerializer.Deserialize<SupplyRequest[]>(body, jsonOpts);
    return Results.Ok(new { success = true, request = created?.FirstOrDefault() });
});

app.MapPut("/api/farmers/supply-requests/{id}", async (string id, HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var input = await JsonSerializer.DeserializeAsync<SupplyRequestInput>(ctx.Request.Body, jsonOpts);
    if (input is null)
        return Results.BadRequest(new { success = false, message = "Invalid request body" });

    var http = factory.CreateClient();
    var (farmerId, err) = await GetOrCreateFarmerIdAsync(http, userId);
    if (farmerId is null)
        return Results.Json(new { success = false, message = $"Farmer profile error: {err}" }, statusCode: 500);

    var payload = JsonSerializer.Serialize(new
    {
        item_name = input.ItemName,
        category = input.Category,
        quantity = input.Quantity,
        quantity_unit = input.QuantityUnit,
        delivery_location = input.DeliveryLocation,
        preferred_date = input.PreferredDate,
        description = input.Description
    });

    var req = new HttpRequestMessage(HttpMethod.Patch,
        $"{supabaseUrl}/rest/v1/supply_requests?id=eq.{id}&farmer_id=eq.{farmerId}&status=eq.pending")
    {
        Content = new StringContent(payload, Encoding.UTF8, "application/json")
    };
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
    req.Headers.Add("Prefer", "return=representation");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Failed to update request: {body}" }, statusCode: (int)resp.StatusCode);

    var updated = JsonSerializer.Deserialize<SupplyRequest[]>(body, jsonOpts);
    return Results.Ok(new { success = true, request = updated?.FirstOrDefault() });
});

app.MapPost("/api/farmers/supply-requests/{id}/cancel", async (string id, HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var http = factory.CreateClient();
    var (farmerId, err) = await GetOrCreateFarmerIdAsync(http, userId);
    if (farmerId is null)
        return Results.Json(new { success = false, message = $"Farmer profile error: {err}" }, statusCode: 500);

    var payload = JsonSerializer.Serialize(new { status = "cancelled" });
    var req = new HttpRequestMessage(HttpMethod.Patch,
        $"{supabaseUrl}/rest/v1/supply_requests?id=eq.{id}&farmer_id=eq.{farmerId}")
    {
        Content = new StringContent(payload, Encoding.UTF8, "application/json")
    };
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
    req.Headers.Add("Prefer", "return=representation");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Failed to cancel request: {body}" }, statusCode: (int)resp.StatusCode);

    var updated = JsonSerializer.Deserialize<SupplyRequest[]>(body, jsonOpts);
    return Results.Ok(new { success = true, request = updated?.FirstOrDefault() });
});

// ----------------------------------------------------------------
// Crop Listings endpoints
// ----------------------------------------------------------------
app.MapGet("/api/farmers/crop-listings", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var http = factory.CreateClient();
    var (farmerId, err) = await GetOrCreateFarmerIdAsync(http, userId);
    if (farmerId is null)
        return Results.Json(new { success = false, message = $"Farmer profile error: {err}" }, statusCode: 500);

    var req = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/crop_listings?farmer_id=eq.{farmerId}&order=created_at.desc&select=*");
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Database error: {body}" }, statusCode: (int)resp.StatusCode);

    var items = JsonSerializer.Deserialize<CropListing[]>(body, jsonOpts);
    return Results.Ok(new { success = true, listings = items ?? [] });
});

app.MapPost("/api/farmers/crop-listings", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var input = await JsonSerializer.DeserializeAsync<CropListingInput>(ctx.Request.Body, jsonOpts);
    if (input is null)
        return Results.BadRequest(new { success = false, message = "Invalid request body" });

    var http = factory.CreateClient();
    var (farmerId, err) = await GetOrCreateFarmerIdAsync(http, userId);
    if (farmerId is null)
        return Results.Json(new { success = false, message = $"Farmer profile error: {err}" }, statusCode: 500);

    var payload = JsonSerializer.Serialize(new
    {
        farmer_id = farmerId,
        crop_name = input.CropName,
        category = input.Category,
        variety = input.Variety,
        quantity = input.Quantity,
        quantity_unit = input.QuantityUnit,
        price_per_unit = input.PricePerUnit,
        harvest_date = string.IsNullOrWhiteSpace(input.HarvestDate) ? null : input.HarvestDate,
        location = input.Location,
        description = input.Description,
        image_url = input.ImageUrl,
        status = string.IsNullOrWhiteSpace(input.Status) ? "available" : input.Status
    });

    var req = new HttpRequestMessage(HttpMethod.Post, $"{supabaseUrl}/rest/v1/crop_listings")
    {
        Content = new StringContent(payload, Encoding.UTF8, "application/json")
    };
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
    req.Headers.Add("Prefer", "return=representation");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Failed to create listing: {body}" }, statusCode: (int)resp.StatusCode);

    var created = JsonSerializer.Deserialize<CropListing[]>(body, jsonOpts);
    return Results.Ok(new { success = true, listing = created?.FirstOrDefault() });
});

app.MapPut("/api/farmers/crop-listings/{id}", async (string id, HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var input = await JsonSerializer.DeserializeAsync<CropListingInput>(ctx.Request.Body, jsonOpts);
    if (input is null)
        return Results.BadRequest(new { success = false, message = "Invalid request body" });

    var http = factory.CreateClient();
    var (farmerId, err) = await GetOrCreateFarmerIdAsync(http, userId);
    if (farmerId is null)
        return Results.Json(new { success = false, message = $"Farmer profile error: {err}" }, statusCode: 500);

    var payload = JsonSerializer.Serialize(new
    {
        crop_name = input.CropName,
        category = input.Category,
        variety = input.Variety,
        quantity = input.Quantity,
        quantity_unit = input.QuantityUnit,
        price_per_unit = input.PricePerUnit,
        harvest_date = string.IsNullOrWhiteSpace(input.HarvestDate) ? null : input.HarvestDate,
        location = input.Location,
        description = input.Description,
        image_url = input.ImageUrl,
        status = string.IsNullOrWhiteSpace(input.Status) ? "available" : input.Status
    });

    var req = new HttpRequestMessage(HttpMethod.Patch,
        $"{supabaseUrl}/rest/v1/crop_listings?id=eq.{id}&farmer_id=eq.{farmerId}")
    {
        Content = new StringContent(payload, Encoding.UTF8, "application/json")
    };
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
    req.Headers.Add("Prefer", "return=representation");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Failed to update listing: {body}" }, statusCode: (int)resp.StatusCode);

    var updated = JsonSerializer.Deserialize<CropListing[]>(body, jsonOpts);
    return Results.Ok(new { success = true, listing = updated?.FirstOrDefault() });
});

app.MapDelete("/api/farmers/crop-listings/{id}", async (string id, HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var http = factory.CreateClient();
    var (farmerId, err) = await GetOrCreateFarmerIdAsync(http, userId);
    if (farmerId is null)
        return Results.Json(new { success = false, message = $"Farmer profile error: {err}" }, statusCode: 500);

    var req = new HttpRequestMessage(HttpMethod.Delete,
        $"{supabaseUrl}/rest/v1/crop_listings?id=eq.{id}&farmer_id=eq.{farmerId}");
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Failed to delete listing: {body}" }, statusCode: (int)resp.StatusCode);

    return Results.Ok(new { success = true });
});

// ----------------------------------------------------------------
// Public Marketplace endpoints
// ----------------------------------------------------------------
app.MapGet("/api/farmers/marketplace", async (IHttpClientFactory factory) =>
{
    var http = factory.CreateClient();
    var req = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/crop_listings?status=eq.available&order=created_at.desc&select=*");
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Database error: {body}" }, statusCode: (int)resp.StatusCode);

    var items = JsonSerializer.Deserialize<CropListing[]>(body, jsonOpts);
    return Results.Ok(new { success = true, crops = items ?? [] });
});

app.MapGet("/api/farmers/marketplace/{id}", async (string id, IHttpClientFactory factory) =>
{
    var http = factory.CreateClient();
    var req = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/crop_listings?id=eq.{id}&select=*");
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Database error: {body}" }, statusCode: (int)resp.StatusCode);

    var crops = JsonSerializer.Deserialize<CropListing[]>(body, jsonOpts);
    var crop = crops?.FirstOrDefault();
    if (crop is null)
        return Results.NotFound(new { success = false, message = "Crop not found" });

    // Fetch farmer_profile to get user_id & farm_name
    string? farmName = null;
    string? farmerUserId = null;
    if (!string.IsNullOrEmpty(crop.FarmerId))
    {
        var fpReq = new HttpRequestMessage(HttpMethod.Get,
            $"{supabaseUrl}/rest/v1/farmer_profiles?id=eq.{crop.FarmerId}&select=user_id,farm_name,farm_location");
        fpReq.Headers.Add("apikey", serviceRoleKey);
        fpReq.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
        var fpResp = await http.SendAsync(fpReq);
        if (fpResp.IsSuccessStatusCode)
        {
            var fps = JsonSerializer.Deserialize<FarmerProfile[]>(await fpResp.Content.ReadAsStringAsync(), jsonOpts);
            var fp = fps?.FirstOrDefault();
            farmName = fp?.FarmName;
            farmerUserId = fp?.UserId;
        }
    }

    // Fetch farmer contact from Admin Service
    string? farmerName = null;
    string? farmerPhone = null;
    string? farmerEmail = null;
    if (!string.IsNullOrEmpty(farmerUserId))
    {
        try
        {
            var adminUrl = Environment.GetEnvironmentVariable("ADMIN_SERVICE_URL") ?? "http://localhost:5001";
            var cResp = await http.GetAsync($"{adminUrl}/api/auth/user-contact/{farmerUserId}");
            if (cResp.IsSuccessStatusCode)
            {
                var contact = JsonSerializer.Deserialize<UserContact>(await cResp.Content.ReadAsStringAsync(), jsonOpts);
                farmerName = contact?.FullName;
                farmerPhone = contact?.Phone;
                farmerEmail = contact?.Email;
            }
        }
        catch { }
    }

    return Results.Ok(new
    {
        success = true,
        crop,
        farmer = new
        {
            farm_name = farmName,
            full_name = farmerName,
            phone = farmerPhone,
            email = farmerEmail
        }
    });
});

// ----------------------------------------------------------------
// Marketplace Orders endpoints
// ----------------------------------------------------------------
app.MapPost("/api/farmers/marketplace/orders", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Please login to place an order" }, statusCode: 401);

    var input = await JsonSerializer.DeserializeAsync<MarketplaceOrderInput>(ctx.Request.Body, jsonOpts);
    if (input is null || string.IsNullOrWhiteSpace(input.CropListingId) || string.IsNullOrWhiteSpace(input.DeliveryAddress) || string.IsNullOrWhiteSpace(input.ContactNumber))
        return Results.BadRequest(new { success = false, message = "crop_listing_id, delivery_address, and contact_number are required" });

    var http = factory.CreateClient();

    // Fetch crop listing for price_per_unit and quantity_unit
    var cReq = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/crop_listings?id=eq.{input.CropListingId}&select=*");
    cReq.Headers.Add("apikey", serviceRoleKey);
    cReq.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var cResp = await http.SendAsync(cReq);
    var crops = JsonSerializer.Deserialize<CropListing[]>(await cResp.Content.ReadAsStringAsync(), jsonOpts);
    var crop = crops?.FirstOrDefault();
    if (crop is null)
        return Results.Json(new { success = false, message = "Crop listing not found" }, statusCode: 404);

    var payload = JsonSerializer.Serialize(new
    {
        buyer_id = userId,
        crop_listing_id = crop.Id,
        quantity = input.Quantity,
        quantity_unit = crop.QuantityUnit,
        price_per_unit = crop.PricePerUnit,
        delivery_address = input.DeliveryAddress,
        contact_number = input.ContactNumber,
        contact_message = input.ContactMessage,
        status = "pending"
    });

    var req = new HttpRequestMessage(HttpMethod.Post, $"{supabaseUrl}/rest/v1/marketplace_orders")
    {
        Content = new StringContent(payload, Encoding.UTF8, "application/json")
    };
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
    req.Headers.Add("Prefer", "return=representation");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Failed to place order: {body}" }, statusCode: (int)resp.StatusCode);

    var created = JsonSerializer.Deserialize<MarketplaceOrder[]>(body, jsonOpts);
    return Results.Ok(new { success = true, order = created?.FirstOrDefault() });
});

app.MapGet("/api/farmers/my-marketplace-orders", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var http = factory.CreateClient();
    var req = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/marketplace_orders?buyer_id=eq.{userId}&order=created_at.desc&select=*,crop_listings(crop_name,location)");
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Database error: {body}" }, statusCode: (int)resp.StatusCode);

    var orders = JsonSerializer.Deserialize<MarketplaceOrder[]>(body, jsonOpts);
    return Results.Ok(new { success = true, orders = orders ?? [] });
});

app.MapGet("/api/farmers/incoming-marketplace-orders", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    var userId = ctx.Request.Headers["x-user-id"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Json(new { success = false, message = "Missing authenticated user ID" }, statusCode: 401);

    var http = factory.CreateClient();
    var (farmerId, err) = await GetOrCreateFarmerIdAsync(http, userId);
    if (farmerId is null)
        return Results.Json(new { success = false, message = $"Farmer profile error: {err}" }, statusCode: 500);

    // Get this farmer's crop_listing IDs
    var cReq = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/crop_listings?farmer_id=eq.{farmerId}&select=id");
    cReq.Headers.Add("apikey", serviceRoleKey);
    cReq.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var cResp = await http.SendAsync(cReq);
    var listings = JsonSerializer.Deserialize<CropListing[]>(await cResp.Content.ReadAsStringAsync(), jsonOpts);
    if (listings is null || listings.Length == 0)
        return Results.Ok(new { success = true, orders = Array.Empty<MarketplaceOrder>() });

    var ids = string.Join(",", listings.Select(l => l.Id));
    var oReq = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/marketplace_orders?crop_listing_id=in.({ids})&order=created_at.desc&select=*,crop_listings(crop_name,location)");
    oReq.Headers.Add("apikey", serviceRoleKey);
    oReq.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var oResp = await http.SendAsync(oReq);
    var body = await oResp.Content.ReadAsStringAsync();
    if (!oResp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Database error: {body}" }, statusCode: (int)oResp.StatusCode);

    var orders = JsonSerializer.Deserialize<MarketplaceOrder[]>(body, jsonOpts);
    return Results.Ok(new { success = true, orders = orders ?? [] });
});

app.MapPost("/api/farmers/marketplace/orders/{id}/status", async (string id, HttpContext ctx, IHttpClientFactory factory) =>
{
    var input = await JsonSerializer.DeserializeAsync<StatusUpdateInput>(ctx.Request.Body, jsonOpts);
    var status = input?.Status?.ToLowerInvariant();
    var allowed = new[] { "pending", "accepted", "rejected", "completed", "cancelled" };
    if (string.IsNullOrEmpty(status) || !Array.Exists(allowed, s => s == status))
        return Results.BadRequest(new { success = false, message = "Invalid order status" });

    var http = factory.CreateClient();
    var req = new HttpRequestMessage(HttpMethod.Patch,
        $"{supabaseUrl}/rest/v1/marketplace_orders?id=eq.{id}")
    {
        Content = new StringContent(JsonSerializer.Serialize(new { status }), Encoding.UTF8, "application/json")
    };
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
    req.Headers.Add("Prefer", "return=representation");

    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = $"Failed to update status: {body}" }, statusCode: (int)resp.StatusCode);

    var updated = JsonSerializer.Deserialize<MarketplaceOrder[]>(body, jsonOpts);
    return Results.Ok(new { success = true, order = updated?.FirstOrDefault() });
});

app.Run();

// ----------------------------------------------------------------
// DTOs
// ----------------------------------------------------------------
record FarmerProfileRequest(
    [property: JsonPropertyName("farm_name")] string? FarmName,
    [property: JsonPropertyName("farm_location")] string? FarmLocation,
    [property: JsonPropertyName("farm_size")] decimal? FarmSize,
    [property: JsonPropertyName("farm_size_unit")] string? FarmSizeUnit
);

class FarmerProfile
{
    [JsonPropertyName("id")] public string? Id { get; set; }
    [JsonPropertyName("user_id")] public string? UserId { get; set; }
    [JsonPropertyName("farm_name")] public string? FarmName { get; set; }
    [JsonPropertyName("farm_location")] public string? FarmLocation { get; set; }
    [JsonPropertyName("farm_size")] public decimal? FarmSize { get; set; }
    [JsonPropertyName("farm_size_unit")] public string? FarmSizeUnit { get; set; }
}

record SupplyRequestInput(
    [property: JsonPropertyName("item_name")] string ItemName,
    [property: JsonPropertyName("category")] string? Category,
    [property: JsonPropertyName("quantity")] decimal Quantity,
    [property: JsonPropertyName("quantity_unit")] string QuantityUnit,
    [property: JsonPropertyName("delivery_location")] string DeliveryLocation,
    [property: JsonPropertyName("preferred_date")] string PreferredDate,
    [property: JsonPropertyName("description")] string? Description
);

class SupplyRequest
{
    [JsonPropertyName("id")] public string? Id { get; set; }
    [JsonPropertyName("farmer_id")] public string? FarmerId { get; set; }
    [JsonPropertyName("item_name")] public string? ItemName { get; set; }
    [JsonPropertyName("category")] public string? Category { get; set; }
    [JsonPropertyName("quantity")] public decimal Quantity { get; set; }
    [JsonPropertyName("quantity_unit")] public string? QuantityUnit { get; set; }
    [JsonPropertyName("delivery_location")] public string? DeliveryLocation { get; set; }
    [JsonPropertyName("preferred_date")] public string? PreferredDate { get; set; }
    [JsonPropertyName("description")] public string? Description { get; set; }
    [JsonPropertyName("status")] public string? Status { get; set; }
    [JsonPropertyName("created_at")] public string? CreatedAt { get; set; }
}

record CropListingInput(
    [property: JsonPropertyName("crop_name")] string CropName,
    [property: JsonPropertyName("category")] string? Category,
    [property: JsonPropertyName("variety")] string? Variety,
    [property: JsonPropertyName("quantity")] decimal Quantity,
    [property: JsonPropertyName("quantity_unit")] string QuantityUnit,
    [property: JsonPropertyName("price_per_unit")] decimal PricePerUnit,
    [property: JsonPropertyName("harvest_date")] string? HarvestDate,
    [property: JsonPropertyName("location")] string Location,
    [property: JsonPropertyName("description")] string? Description,
    [property: JsonPropertyName("image_url")] string? ImageUrl,
    [property: JsonPropertyName("status")] string? Status
);

class CropListing
{
    [JsonPropertyName("id")] public string? Id { get; set; }
    [JsonPropertyName("farmer_id")] public string? FarmerId { get; set; }
    [JsonPropertyName("crop_name")] public string? CropName { get; set; }
    [JsonPropertyName("category")] public string? Category { get; set; }
    [JsonPropertyName("variety")] public string? Variety { get; set; }
    [JsonPropertyName("quantity")] public decimal Quantity { get; set; }
    [JsonPropertyName("quantity_unit")] public string? QuantityUnit { get; set; }
    [JsonPropertyName("price_per_unit")] public decimal PricePerUnit { get; set; }
    [JsonPropertyName("harvest_date")] public string? HarvestDate { get; set; }
    [JsonPropertyName("location")] public string? Location { get; set; }
    [JsonPropertyName("description")] public string? Description { get; set; }
    [JsonPropertyName("image_url")] public string? ImageUrl { get; set; }
    [JsonPropertyName("status")] public string? Status { get; set; }
    [JsonPropertyName("created_at")] public string? CreatedAt { get; set; }
}

record StatusUpdateInput(
    [property: JsonPropertyName("status")] string? Status
);

class UserContact
{
    [JsonPropertyName("id")] public string? Id { get; set; }
    [JsonPropertyName("full_name")] public string? FullName { get; set; }
    [JsonPropertyName("email")] public string? Email { get; set; }
    [JsonPropertyName("phone")] public string? Phone { get; set; }
}

record MarketplaceOrderInput(
    [property: JsonPropertyName("crop_listing_id")] string? CropListingId,
    [property: JsonPropertyName("quantity")] decimal Quantity,
    [property: JsonPropertyName("delivery_address")] string? DeliveryAddress,
    [property: JsonPropertyName("contact_number")] string? ContactNumber,
    [property: JsonPropertyName("contact_message")] string? ContactMessage
);

class CropListingSummary
{
    [JsonPropertyName("crop_name")] public string? CropName { get; set; }
    [JsonPropertyName("location")] public string? Location { get; set; }
}

class MarketplaceOrder
{
    [JsonPropertyName("id")] public string? Id { get; set; }
    [JsonPropertyName("buyer_id")] public string? BuyerId { get; set; }
    [JsonPropertyName("crop_listing_id")] public string? CropListingId { get; set; }
    [JsonPropertyName("quantity")] public decimal Quantity { get; set; }
    [JsonPropertyName("quantity_unit")] public string? QuantityUnit { get; set; }
    [JsonPropertyName("price_per_unit")] public decimal PricePerUnit { get; set; }
    [JsonPropertyName("total_amount")] public decimal? TotalAmount { get; set; }
    [JsonPropertyName("delivery_address")] public string? DeliveryAddress { get; set; }
    [JsonPropertyName("contact_number")] public string? ContactNumber { get; set; }
    [JsonPropertyName("contact_message")] public string? ContactMessage { get; set; }
    [JsonPropertyName("status")] public string? Status { get; set; }
    [JsonPropertyName("created_at")] public string? CreatedAt { get; set; }
    [JsonPropertyName("crop_listings")] public CropListingSummary? CropListings { get; set; }
}
