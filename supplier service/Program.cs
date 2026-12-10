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
// GET /api/suppliers/profile — Fetch authenticated supplier's profile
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
    return Results.Ok(new
    {
        success = true,
        profile = profiles?.FirstOrDefault()
    });
});

// ----------------------------------------------------------------
// PUT /api/suppliers/profile — Create or update supplier profile
// ----------------------------------------------------------------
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
    return Results.Ok(new
    {
        success = true,
        message = "Supplier profile updated",
        profile = saved?.FirstOrDefault()
    });
});

app.Run();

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
