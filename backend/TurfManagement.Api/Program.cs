using System.Net;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.OpenApi.Models;
using TurfManagement.Api.Data;
using TurfManagement.Api.Security;
using TurfManagement.Api.Services;

var builder = WebApplication.CreateBuilder(args);

TokenService.Configure(builder.Configuration);

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.ForwardLimit = 2;
    options.KnownNetworks.Clear();
    options.KnownProxies.Clear();
});

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "Saha Merkezi API",
        Version = "v1",
        Description = "Handwritten ASP.NET Core Web API with pure ADO.NET (Microsoft.Data.SqlClient) and dual SQL Query Logging."
    });
});

builder.Services.AddSingleton<SqlDbExecutor>();
builder.Services.AddSingleton<EmailService>();

string[] configuredOrigins = builder.Configuration
    .GetSection("Security:AllowedOrigins")
    .Get<string[]>()?
    .Where(o => !string.IsNullOrWhiteSpace(o))
    .ToArray() ?? [];

builder.Services.AddCors(options =>
{
    options.AddPolicy("AppCors", policy =>
    {
        if (configuredOrigins.Length > 0)
        {
            policy.WithOrigins(configuredOrigins)
                  .AllowAnyMethod()
                  .AllowAnyHeader();
        }
        else if (builder.Environment.IsDevelopment())
        {
            policy.WithOrigins(
                      "http://localhost:5173",
                      "http://localhost:5050",
                      "https://localhost:5051",
                      "http://127.0.0.1:5062")
                  .AllowAnyMethod()
                  .AllowAnyHeader();
        }
        // In Production without configured external origins, same-origin requests do not need permissive CORS headers.
    });
});

static string ResolveClientIp(HttpContext httpContext)
{
    if (httpContext.Request.Headers.TryGetValue("CF-Connecting-IP", out var cfValues))
    {
        string? cfIp = cfValues.FirstOrDefault()?.Trim();
        if (!string.IsNullOrWhiteSpace(cfIp) && IPAddress.TryParse(cfIp, out var parsedCf))
        {
            return parsedCf.ToString();
        }
    }

    return httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
}

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (context, cancellationToken) =>
    {
        context.HttpContext.Response.ContentType = "application/json; charset=utf-8";
        await context.HttpContext.Response.WriteAsJsonAsync(
            new { error = "Çok fazla deneme yaptınız. Lütfen 1 dakika sonra tekrar deneyin." },
            cancellationToken);
    };

    options.AddPolicy("auth-limit", httpContext =>
    {
        string ip = ResolveClientIp(httpContext);
        return RateLimitPartition.GetFixedWindowLimiter(ip, _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 12,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0,
            AutoReplenishment = true
        });
    });
});

var app = builder.Build();

if (!app.Environment.IsDevelopment() && TokenService.IsUsingDefaultSecret)
{
    app.Logger.LogWarning("SAHAMERKEZI_TOKEN_SECRET / Security:TokenSecret is not set. Configure a 32+ char secret before public production traffic.");
}

app.UseForwardedHeaders();

app.UseExceptionHandler(errApp =>
{
    errApp.Run(async context =>
    {
        context.Response.StatusCode = StatusCodes.Status500InternalServerError;
        context.Response.ContentType = "application/json; charset=utf-8";
        await context.Response.WriteAsJsonAsync(new
        {
            error = "Sunucu tarafında beklenmeyen bir hata oluştu. Lütfen tekrar deneyin."
        });
    });
});

app.Use(async (context, next) =>
{
    context.Response.Headers["X-Content-Type-Options"] = "nosniff";
    context.Response.Headers["X-Frame-Options"] = "SAMEORIGIN";
    context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    context.Response.Headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()";
    if (!app.Environment.IsDevelopment() && context.Request.IsHttps)
    {
        context.Response.Headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
    }
    await next();
});

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(c =>
    {
        c.SwaggerEndpoint("/swagger/v1/swagger.json", "TurfManagement.Api v1");
    });
}

app.UseCors("AppCors");
app.UseRateLimiter();
app.UseDefaultFiles();
app.UseStaticFiles();
app.MapControllers();
app.MapFallbackToFile("index.html");

app.Run();
