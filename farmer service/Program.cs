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
// GET /api/farmers/profile — Fetch authenticated farmer's profile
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
    return Results.Ok(new
    {
        success = true,
        profile = profiles?.FirstOrDefault()
    });
});

// ----------------------------------------------------------------
// PUT /api/farmers/profile — Create or update farmer profile
// ----------------------------------------------------------------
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
    return Results.Ok(new
    {
        success = true,
        message = "Farmer profile updated",
        profile = saved?.FirstOrDefault()
    });
});

app.Run();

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
