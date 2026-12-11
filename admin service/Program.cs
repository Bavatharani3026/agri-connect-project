using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

var builder = WebApplication.CreateBuilder(args);

// Services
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

// MVP convenience: the three services already keep their Supabase settings
// in sibling .env files. Read those files as a fallback so the admin service
// can show cross-service data without requiring a second copy of the keys.
string ReadDotEnvValue(string filePath, string key)
{
    if (!File.Exists(filePath)) return "";
    foreach (var line in File.ReadAllLines(filePath))
    {
        var trimmed = line.Trim();
        if (string.IsNullOrEmpty(trimmed) || trimmed.StartsWith('#')) continue;
        var parts = trimmed.Split('=', 2);
        if (parts.Length == 2 && parts[0].Trim() == key) return parts[1].Trim();
    }
    return "";
}

var projectRoot = Directory.GetParent(Directory.GetCurrentDirectory())?.FullName ?? "";
var farmerEnvPath = Path.Combine(projectRoot, "farmer service", ".env");
var supplierEnvPath = Path.Combine(projectRoot, "supplier service", ".env");

// --- Config ---
var config = app.Configuration;
var supabaseUrl = Environment.GetEnvironmentVariable("NEXT_PUBLIC_SUPABASE_URL")
    ?? config["Supabase:Url"]
    ?? "https://wtyydxjnzqlitpufxnqu.supabase.co";
var anonKey = Environment.GetEnvironmentVariable("NEXT_PUBLIC_SUPABASE_ANON_KEY")
    ?? config["Supabase:AnonKey"]
    ?? "";
var serviceRoleKey = Environment.GetEnvironmentVariable("SUPABASE_SERVICE_ROLE_KEY")
    ?? config["Supabase:ServiceRoleKey"]
    ?? "";

// These are intentionally separate because the farmer and supplier services
// use different Supabase projects/databases.
var farmerSupabaseUrl = Environment.GetEnvironmentVariable("FARMER_SUPABASE_URL")
    ?? ReadDotEnvValue(farmerEnvPath, "NEXT_PUBLIC_SUPABASE_URL");
var farmerServiceRoleKey = Environment.GetEnvironmentVariable("FARMER_SUPABASE_SERVICE_ROLE_KEY")
    ?? ReadDotEnvValue(farmerEnvPath, "SUPABASE_SERVICE_ROLE_KEY");
var supplierSupabaseUrl = Environment.GetEnvironmentVariable("SUPPLIER_SUPABASE_URL")
    ?? ReadDotEnvValue(supplierEnvPath, "NEXT_PUBLIC_SUPABASE_URL");
var supplierServiceRoleKey = Environment.GetEnvironmentVariable("SUPPLIER_SUPABASE_SERVICE_ROLE_KEY")
    ?? ReadDotEnvValue(supplierEnvPath, "SUPABASE_SERVICE_ROLE_KEY");

Console.WriteLine($"[Admin Service] Supabase URL: {supabaseUrl}");
Console.WriteLine($"[Admin Service] Anon Key loaded: {!string.IsNullOrEmpty(anonKey)}");
Console.WriteLine($"[Admin Service] Service Role Key loaded: {!string.IsNullOrEmpty(serviceRoleKey)}");

var jsonOpts = new JsonSerializerOptions { PropertyNameCaseInsensitive = true };

// ----------------------------------------------------------------
// Health endpoints
// ----------------------------------------------------------------
app.MapGet("/", () => Results.Ok(new { service = "Admin Service", status = "Healthy", port = 5001 }));
app.MapGet("/api/auth/health", () => Results.Ok(new { service = "Admin Service", status = "Healthy", port = 5001 }));
app.MapGet("/health", () => Results.Ok(new { service = "Admin Service", status = "Healthy", port = 5001 }));

// ----------------------------------------------------------------
// Login Handler
// ----------------------------------------------------------------
var handleLogin = async (HttpContext ctx, IHttpClientFactory factory) =>
{
    LoginRequest? req;
    try
    {
        req = await JsonSerializer.DeserializeAsync<LoginRequest>(ctx.Request.Body, jsonOpts);
    }
    catch (Exception ex)
    {
        Console.WriteLine($"[Admin Auth] Error deserializing body: {ex.Message}");
        return Results.BadRequest(new { success = false, message = "Invalid request body" });
    }

    if (req is null || string.IsNullOrWhiteSpace(req.Email) || string.IsNullOrWhiteSpace(req.Password))
    {
        return Results.BadRequest(new { success = false, message = "Email and password are required" });
    }

    Console.WriteLine($"[Admin Auth] Processing login attempt for: {req.Email}");

    var http = factory.CreateClient();

    // Step 1: Authenticate with Supabase Auth
    var authBody = JsonSerializer.Serialize(new { email = req.Email, password = req.Password });
    var authReq = new HttpRequestMessage(HttpMethod.Post, $"{supabaseUrl}/auth/v1/token?grant_type=password")
    {
        Content = new StringContent(authBody, Encoding.UTF8, "application/json")
    };
    authReq.Headers.Add("apikey", anonKey);

    HttpResponseMessage authResp;
    try
    {
        authResp = await http.SendAsync(authReq);
    }
    catch (Exception ex)
    {
        Console.WriteLine($"[Admin Auth] Failed to contact Supabase: {ex.Message}");
        return Results.Problem($"Auth service connection error: {ex.Message}");
    }

    var authJson = await authResp.Content.ReadAsStringAsync();

    if (!authResp.IsSuccessStatusCode)
    {
        Console.WriteLine($"[Admin Auth] Supabase auth failed ({authResp.StatusCode}): {authJson}");
        string errMsg = "Invalid credentials";
        try
        {
            var errObj = JsonSerializer.Deserialize<SupabaseErrorResponse>(authJson, jsonOpts);
            if (!string.IsNullOrEmpty(errObj?.ErrorDescription)) errMsg = errObj.ErrorDescription;
            else if (!string.IsNullOrEmpty(errObj?.Message)) errMsg = errObj.Message;
            else if (!string.IsNullOrEmpty(errObj?.Msg)) errMsg = errObj.Msg;
        }
        catch { }

        return Results.Json(new { success = false, message = errMsg }, statusCode: (int)authResp.StatusCode);
    }

    var authData = JsonSerializer.Deserialize<SupabaseAuthResponse>(authJson, jsonOpts);
    if (authData is null || string.IsNullOrEmpty(authData.AccessToken) || authData.User is null)
    {
        return Results.Json(new { success = false, message = "Invalid credentials" }, statusCode: 401);
    }

    var supabaseUserId = authData.User.Id;
    var accessToken = authData.AccessToken;

    // Step 2: Query platform_users by auth_user_id
    var userReq = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/platform_users?auth_user_id=eq.{supabaseUserId}&select=*");
    userReq.Headers.Add("apikey", serviceRoleKey);
    userReq.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    HttpResponseMessage userResp;
    try
    {
        userResp = await http.SendAsync(userReq);
    }
    catch (Exception ex)
    {
        Console.WriteLine($"[Admin Auth] Database query failed: {ex.Message}");
        return Results.Problem($"Database connection error: {ex.Message}");
    }

    if (!userResp.IsSuccessStatusCode)
    {
        var errText = await userResp.Content.ReadAsStringAsync();
        Console.WriteLine($"[Admin Auth] platform_users lookup error: {errText}");
        return Results.Json(new { success = false, message = "User profile not found in database" }, statusCode: 404);
    }

    var userJson = await userResp.Content.ReadAsStringAsync();
    var users = JsonSerializer.Deserialize<PlatformUser[]>(userJson, jsonOpts);

    if (users is null || users.Length == 0)
    {
        Console.WriteLine($"[Admin Auth] No platform_users record for auth_user_id: {supabaseUserId}");
        return Results.Json(new { success = false, message = "No assigned platform profile found for this user" }, statusCode: 403);
    }

    var platformUser = users[0];

    if (platformUser.Status != "active")
    {
        Console.WriteLine($"[Admin Auth] User {platformUser.Email} is not active (status: {platformUser.Status})");
        return Results.Json(new { success = false, message = $"Account is {platformUser.Status}" }, statusCode: 403);
    }

    Console.WriteLine($"[Admin Auth] Login successful for {platformUser.Email} (Role: {platformUser.Role})");

    return Results.Ok(new
    {
        success = true,
        role = platformUser.Role,
        token = accessToken,
        user = new
        {
            id = platformUser.Id,
            email = platformUser.Email,
            full_name = platformUser.FullName,
            role = platformUser.Role,
            status = platformUser.Status
        }
    });
};

app.MapPost("/api/auth/login", handleLogin);
app.MapPost("/login", handleLogin);

// ----------------------------------------------------------------
// Verify Token Handler (for API Gateway)
// ----------------------------------------------------------------
app.MapGet("/api/auth/verify", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    var authHeader = ctx.Request.Headers.Authorization.FirstOrDefault();
    if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        return Results.Json(new { success = false, message = "Missing or invalid Authorization header" }, statusCode: 401);

    var token = authHeader["Bearer ".Length..].Trim();
    var http = factory.CreateClient();

    var authReq = new HttpRequestMessage(HttpMethod.Get, $"{supabaseUrl}/auth/v1/user");
    authReq.Headers.Add("apikey", anonKey);
    authReq.Headers.Add("Authorization", $"Bearer {token}");

    HttpResponseMessage authResp;
    try
    {
        authResp = await http.SendAsync(authReq);
    }
    catch (Exception ex)
    {
        return Results.Problem($"Auth service error: {ex.Message}");
    }

    if (!authResp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = "Invalid or expired token" }, statusCode: 401);

    var authUser = JsonSerializer.Deserialize<SupabaseAuthUser>(await authResp.Content.ReadAsStringAsync(), jsonOpts);
    if (authUser is null || string.IsNullOrEmpty(authUser.Id))
        return Results.Json(new { success = false, message = "Invalid token user" }, statusCode: 401);

    var userReq = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/platform_users?auth_user_id=eq.{authUser.Id}&select=*");
    userReq.Headers.Add("apikey", serviceRoleKey);
    userReq.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var userResp = await http.SendAsync(userReq);
    if (!userResp.IsSuccessStatusCode)
        return Results.Json(new { success = false, message = "User profile not found" }, statusCode: 404);

    var users = JsonSerializer.Deserialize<PlatformUser[]>(await userResp.Content.ReadAsStringAsync(), jsonOpts);
    if (users is null || users.Length == 0)
        return Results.Json(new { success = false, message = "User profile not found" }, statusCode: 403);

    var platformUser = users[0];
    if (platformUser.Status != "active")
        return Results.Json(new { success = false, message = $"Account is {platformUser.Status}" }, statusCode: 403);

    return Results.Ok(new
    {
        success = true,
        user_id = platformUser.Id,
        auth_user_id = platformUser.AuthUserId,
        role = platformUser.Role,
        email = platformUser.Email,
        full_name = platformUser.FullName
    });
});

app.MapGet("/api/auth/user-contact/{id}", async (string id, IHttpClientFactory factory) =>
{
    var http = factory.CreateClient();
    var userReq = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/platform_users?id=eq.{id}&select=id,full_name,email,phone");
    userReq.Headers.Add("apikey", serviceRoleKey);
    userReq.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    var userResp = await http.SendAsync(userReq);
    if (!userResp.IsSuccessStatusCode)
        return Results.NotFound();

    var users = JsonSerializer.Deserialize<PlatformUser[]>(await userResp.Content.ReadAsStringAsync(), jsonOpts);
    var u = users?.FirstOrDefault();
    if (u is null) return Results.NotFound();

    return Results.Ok(new
    {
        id = u.Id,
        full_name = u.FullName,
        email = u.Email,
        phone = u.Phone
    });
});

// ----------------------------------------------------------------
// Admin management and reporting endpoints
// ----------------------------------------------------------------
bool IsAdmin(HttpContext ctx) =>
    string.Equals(ctx.Request.Headers["x-user-role"].FirstOrDefault(), "admin", StringComparison.OrdinalIgnoreCase);

app.MapGet("/api/admin/users", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    if (!IsAdmin(ctx)) return Results.Json(new { success = false, message = "Administrator access required" }, statusCode: 403);
    var http = factory.CreateClient();
    var req = new HttpRequestMessage(HttpMethod.Get,
        $"{supabaseUrl}/rest/v1/platform_users?select=*&order=created_at.desc");
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode) return Results.Json(new { success = false, message = body }, statusCode: (int)resp.StatusCode);
    var users = JsonSerializer.Deserialize<PlatformUser[]>(body, jsonOpts) ?? [];
    return Results.Ok(new { success = true, users });
});

app.MapPatch("/api/admin/users/{id}/status", async (string id, HttpContext ctx, IHttpClientFactory factory) =>
{
    if (!IsAdmin(ctx)) return Results.Json(new { success = false, message = "Administrator access required" }, statusCode: 403);
    var input = await JsonSerializer.DeserializeAsync<StatusRequest>(ctx.Request.Body, jsonOpts);
    var allowed = new[] { "active", "inactive", "suspended" };
    if (input is null || !allowed.Contains(input.Status?.ToLowerInvariant()))
        return Results.BadRequest(new { success = false, message = "status must be active, inactive, or suspended" });

    var http = factory.CreateClient();
    var req = new HttpRequestMessage(HttpMethod.Patch,
        $"{supabaseUrl}/rest/v1/platform_users?id=eq.{id}")
    {
        Content = new StringContent(JsonSerializer.Serialize(new { status = input.Status!.ToLowerInvariant() }), Encoding.UTF8, "application/json")
    };
    req.Headers.Add("apikey", serviceRoleKey);
    req.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
    req.Headers.Add("Prefer", "return=representation");
    var resp = await http.SendAsync(req);
    var body = await resp.Content.ReadAsStringAsync();
    if (!resp.IsSuccessStatusCode) return Results.Json(new { success = false, message = body }, statusCode: (int)resp.StatusCode);
    var updated = JsonSerializer.Deserialize<PlatformUser[]>(body, jsonOpts)?.FirstOrDefault();
    return Results.Ok(new { success = true, user = updated });
});

async Task<JsonElement[]> ReadRemoteRowsAsync(HttpClient http, string baseUrl, string key, string table, string orderColumn = "created_at")
{
    if (string.IsNullOrWhiteSpace(baseUrl) || string.IsNullOrWhiteSpace(key)) return [];
    var req = new HttpRequestMessage(HttpMethod.Get, $"{baseUrl}/rest/v1/{table}?select=*&order={orderColumn}.desc");
    req.Headers.Add("apikey", key);
    req.Headers.Add("Authorization", $"Bearer {key}");
    var resp = await http.SendAsync(req);
    if (!resp.IsSuccessStatusCode) return [];
    using var doc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync());
    return doc.RootElement.EnumerateArray().Select(x => x.Clone()).ToArray();
}

app.MapGet("/api/admin/overview", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    if (!IsAdmin(ctx)) return Results.Json(new { success = false, message = "Administrator access required" }, statusCode: 403);
    var http = factory.CreateClient();
    var users = await ReadRemoteRowsAsync(http, supabaseUrl, serviceRoleKey, "platform_users");
    var farmerProfiles = await ReadRemoteRowsAsync(http, farmerSupabaseUrl, farmerServiceRoleKey, "farmer_profiles");
    var farmerOrders = await ReadRemoteRowsAsync(http, farmerSupabaseUrl, farmerServiceRoleKey, "marketplace_orders");
    var supplierProfiles = await ReadRemoteRowsAsync(http, supplierSupabaseUrl, supplierServiceRoleKey, "supplier_profiles");
    var supplierOrders = await ReadRemoteRowsAsync(http, supplierSupabaseUrl, supplierServiceRoleKey, "orders", "order_date");
    return Results.Ok(new { success = true, users, farmer_profiles = farmerProfiles, farmer_orders = farmerOrders, supplier_profiles = supplierProfiles, supplier_orders = supplierOrders });
});

// ----------------------------------------------------------------
// Register Handler
// ----------------------------------------------------------------
var handleRegister = async (HttpContext ctx, IHttpClientFactory factory) =>
{
    RegisterRequest? req;
    try
    {
        req = await JsonSerializer.DeserializeAsync<RegisterRequest>(ctx.Request.Body, jsonOpts);
    }
    catch (Exception ex)
    {
        Console.WriteLine($"[Admin Auth] Error deserializing register body: {ex.Message}");
        return Results.BadRequest(new { success = false, message = "Invalid request body" });
    }

    if (req is null || string.IsNullOrWhiteSpace(req.Email) || string.IsNullOrWhiteSpace(req.Password)
        || string.IsNullOrWhiteSpace(req.FullName) || string.IsNullOrWhiteSpace(req.Role))
    {
        return Results.BadRequest(new { success = false, message = "Email, password, full_name, and role are required" });
    }

    var isAdminRequest = string.Equals(ctx.Request.Headers["x-user-role"].FirstOrDefault(), "admin", StringComparison.OrdinalIgnoreCase);
    var allowedRoles = isAdminRequest ? new[] { "farmer", "supplier", "officer" } : new[] { "farmer", "supplier" };
    if (!Array.Exists(allowedRoles, r => r == req.Role.ToLowerInvariant()))
    {
        return Results.BadRequest(new { success = false, message = "Role must be 'farmer' or 'supplier'" });
    }

    Console.WriteLine($"[Admin Auth] Registering new {req.Role}: {req.Email} ({req.FullName})");

    var http = factory.CreateClient();

    // Step 1: Create user via Supabase Admin Auth API (auto-confirms email and bypasses SMTP rate limits)
    var signupBody = JsonSerializer.Serialize(new
    {
        email = req.Email,
        password = req.Password,
        email_confirm = true
    });
    var signupReq = new HttpRequestMessage(HttpMethod.Post, $"{supabaseUrl}/auth/v1/admin/users")
    {
        Content = new StringContent(signupBody, Encoding.UTF8, "application/json")
    };
    signupReq.Headers.Add("apikey", serviceRoleKey);
    signupReq.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");

    HttpResponseMessage signupResp;
    try
    {
        signupResp = await http.SendAsync(signupReq);
    }
    catch (Exception ex)
    {
        Console.WriteLine($"[Admin Auth] Supabase signup connection error: {ex.Message}");
        return Results.Problem($"Auth service error: {ex.Message}");
    }

    var signupJson = await signupResp.Content.ReadAsStringAsync();

    if (!signupResp.IsSuccessStatusCode)
    {
        Console.WriteLine($"[Admin Auth] Supabase signup failed ({signupResp.StatusCode}): {signupJson}");
        string message = "Registration failed";
        try
        {
            var errData = JsonSerializer.Deserialize<SupabaseErrorResponse>(signupJson, jsonOpts);
            if (!string.IsNullOrEmpty(errData?.Message)) message = errData.Message;
            else if (!string.IsNullOrEmpty(errData?.ErrorDescription)) message = errData.ErrorDescription;
            else if (!string.IsNullOrEmpty(errData?.Msg)) message = errData.Msg;
        }
        catch { }
        return Results.Json(new { success = false, message }, statusCode: (int)signupResp.StatusCode);
    }

    var signupData = JsonSerializer.Deserialize<SupabaseSignupResponse>(signupJson, jsonOpts);
    if (signupData is null || string.IsNullOrEmpty(signupData.Id))
    {
        return Results.Json(new { success = false, message = "Failed to retrieve new user ID from auth provider" }, statusCode: 400);
    }

    // Step 2: Insert into platform_users
    var insertBody = JsonSerializer.Serialize(new
    {
        auth_user_id = signupData.Id,
        full_name = req.FullName,
        email = req.Email,
        role = req.Role.ToLowerInvariant(),
        phone = req.Phone ?? "",
        status = "active"
    });

    var insertReq = new HttpRequestMessage(HttpMethod.Post, $"{supabaseUrl}/rest/v1/platform_users")
    {
        Content = new StringContent(insertBody, Encoding.UTF8, "application/json")
    };
    insertReq.Headers.Add("apikey", serviceRoleKey);
    insertReq.Headers.Add("Authorization", $"Bearer {serviceRoleKey}");
    insertReq.Headers.Add("Prefer", "return=minimal");

    HttpResponseMessage insertResp;
    try
    {
        insertResp = await http.SendAsync(insertReq);
    }
    catch (Exception ex)
    {
        Console.WriteLine($"[Admin Auth] Failed to insert into platform_users: {ex.Message}");
        return Results.Problem($"Database error: {ex.Message}");
    }

    if (!insertResp.IsSuccessStatusCode)
    {
        var errText = await insertResp.Content.ReadAsStringAsync();
        Console.WriteLine($"[Admin Auth] platform_users insert failed ({insertResp.StatusCode}): {errText}");
        string message = "Failed to create user profile";
        try
        {
            var errData = JsonSerializer.Deserialize<SupabaseErrorResponse>(errText, jsonOpts);
            if (!string.IsNullOrEmpty(errData?.Message)) message = errData.Message;
        }
        catch { }
        return Results.Json(new { success = false, message }, statusCode: 400);
    }

    Console.WriteLine($"[Admin Auth] Registration completed for {req.Email}");

    return Results.Ok(new
    {
        success = true,
        message = "Registration successful",
        role = req.Role.ToLowerInvariant()
    });
};

app.MapPost("/api/auth/register", handleRegister);
app.MapPost("/register", handleRegister);
app.MapPost("/api/admin/officers", async (HttpContext ctx, IHttpClientFactory factory) =>
{
    if (!IsAdmin(ctx)) return Results.Json(new { success = false, message = "Administrator access required" }, statusCode: 403);
    ctx.Request.Headers["x-user-role"] = "admin";
    return await handleRegister(ctx, factory);
});

app.Run();

// ----------------------------------------------------------------
// DTOs
// ----------------------------------------------------------------
record LoginRequest(
    [property: JsonPropertyName("email")] string? Email,
    [property: JsonPropertyName("password")] string? Password
);

record RegisterRequest(
    [property: JsonPropertyName("email")] string? Email,
    [property: JsonPropertyName("password")] string? Password,
    [property: JsonPropertyName("full_name")] string? FullName,
    [property: JsonPropertyName("role")] string? Role,
    [property: JsonPropertyName("phone")] string? Phone
);

record StatusRequest(
    [property: JsonPropertyName("status")] string? Status
);

class SupabaseAuthResponse
{
    [JsonPropertyName("access_token")] public string? AccessToken { get; set; }
    [JsonPropertyName("user")] public SupabaseAuthUser? User { get; set; }
}

class SupabaseAuthUser
{
    [JsonPropertyName("id")] public string? Id { get; set; }
}

class SupabaseSignupResponse
{
    [JsonPropertyName("id")] public string? Id { get; set; }
}

class PlatformUser
{
    [JsonPropertyName("id")] public string? Id { get; set; }
    [JsonPropertyName("auth_user_id")] public string? AuthUserId { get; set; }
    [JsonPropertyName("full_name")] public string? FullName { get; set; }
    [JsonPropertyName("email")] public string? Email { get; set; }
    [JsonPropertyName("role")] public string? Role { get; set; }
    [JsonPropertyName("status")] public string? Status { get; set; }
    [JsonPropertyName("phone")] public string? Phone { get; set; }
}

class SupabaseErrorResponse
{
    [JsonPropertyName("message")] public string? Message { get; set; }
    [JsonPropertyName("msg")] public string? Msg { get; set; }
    [JsonPropertyName("error_description")] public string? ErrorDescription { get; set; }
}
