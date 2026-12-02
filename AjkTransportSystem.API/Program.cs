using AjkTransportSystem.API.Data;
using AjkTransportSystem.API.Models;
using AjkTransportSystem.API.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using System.Text;
using Microsoft.AspNetCore.HttpOverrides;

var builder = WebApplication.CreateBuilder(args);

// Ensure environment variables provider is registered and active
builder.Configuration.AddEnvironmentVariables();

// Port binding - Read via Configuration for case-insensitive lookup, fallback to port 80
var configuredUrls = builder.Configuration["ASPNETCORE_URLS"]
    ?? (builder.Configuration["ASPNETCORE_HTTP_PORTS"] != null 
        ? $"http://0.0.0.0:{builder.Configuration["ASPNETCORE_HTTP_PORTS"]}"
        : null)
    ?? (builder.Configuration["PORT"] != null 
        ? $"http://0.0.0.0:{builder.Configuration["PORT"]}"
        : "http://0.0.0.0:80");

builder.WebHost.UseUrls(configuredUrls);

builder.Services.AddControllers();
builder.Services.AddSignalR();

// Configure CORS - Read case-insensitively from configuration
var corsOrigins = builder.Configuration["Cors:AllowedOrigins"];
var allowVercelPreviews = (builder.Configuration["Cors:AllowVercelPreviews"] ?? "true")
    .Equals("true", StringComparison.OrdinalIgnoreCase);

var allowedOrigins = (corsOrigins ?? "https://transport-bleo.vercel.app,http://localhost:4200")
    .Split(new[] { ',', ';' }, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
    .Select(origin => origin.TrimEnd('/'))
    .ToArray();

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowConfiguredOrigins", policy =>
    {
        // One check for both: SetIsOriginAllowed replaces the WithOrigins list, so the
        // configured origins must be part of it (before, only *.vercel.app passed).
        policy.SetIsOriginAllowed(origin =>
              {
                  if (string.IsNullOrWhiteSpace(origin)) return false;
                  if (allowedOrigins.Contains(origin.TrimEnd('/'), StringComparer.OrdinalIgnoreCase)) return true;
                  if (!allowVercelPreviews) return false;
                  try
                  {
                      var uri = new Uri(origin);
                      return uri.Host.EndsWith(".vercel.app", StringComparison.OrdinalIgnoreCase);
                  }
                  catch
                  {
                      return false;
                  }
              })
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials();
    });
});

// Read and validate JWT settings case-insensitively from Configuration
var jwtKey = builder.Configuration["Jwt:Key"];
if (string.IsNullOrWhiteSpace(jwtKey) || jwtKey.Length < 32 || jwtKey.Contains("YOUR_"))
{
    var err = "FATAL: Jwt:Key configuration is required and must be at least 32 characters long.";
    Console.WriteLine(err);
    throw new InvalidOperationException(err);
}

var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "AjkTransportSystem";
var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "AjkTransportSystemUsers";

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtIssuer,
            ValidAudience = jwtAudience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey))
        };
        // SignalR (WebSockets) can't send headers from the browser: the token comes in the query string
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var accessToken = context.Request.Query["access_token"];
                var path = context.HttpContext.Request.Path;
                if (!string.IsNullOrEmpty(accessToken) && (path.StartsWithSegments("/hubs") || path.StartsWithSegments("/m/hubs")))
                {
                    context.Token = accessToken;
                }
                return Task.CompletedTask;
            }
        };
    });

builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<AjkTransportSystem.API.Services.ITenantProvider, AjkTransportSystem.API.Services.TenantProvider>();
builder.Services.AddScoped<AjkTransportSystem.API.Services.IEmailService, AjkTransportSystem.API.Services.EmailService>();

// Read and validate database connection string case-insensitively from Configuration
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? builder.Configuration["DATABASE_URL"]
    ?? builder.Configuration["SQL_CONNECTION_STRING"];

if (string.IsNullOrWhiteSpace(connectionString) || connectionString.Contains("YOUR_"))
{
    var err = "FATAL: ConnectionStrings:DefaultConnection configuration is required.";
    Console.WriteLine(err);
    throw new InvalidOperationException(err);
}

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(connectionString, sqlServerOptions =>
    {
        sqlServerOptions.EnableRetryOnFailure(
            maxRetryCount: 5,
            maxRetryDelay: TimeSpan.FromSeconds(10),
            errorNumbersToAdd: null);
    }));

// Clean Architecture: Register Generic Repository & Unit of Work Services
builder.Services.AddScoped(typeof(AjkTransportSystem.API.Repositories.IRepository<>), typeof(AjkTransportSystem.API.Repositories.Repository<>));
builder.Services.AddScoped<AjkTransportSystem.API.Repositories.IUnitOfWork, AjkTransportSystem.API.Repositories.UnitOfWork>();

// Ride-hailing module for the AJK Transport Android app (AjkTransportSystem.API/Mobile, routes under /m/api)
builder.Services.AddSingleton<AjkTransportSystem.API.Mobile.Services.RoadNetwork>();
builder.Services.AddSingleton<AjkTransportSystem.API.Mobile.Services.GoogleRoutes>();
builder.Services.AddSingleton<AjkTransportSystem.API.Mobile.Services.RideTimers>();
builder.Services.AddSingleton<AjkTransportSystem.API.Mobile.Services.RideRealtime>();
builder.Services.AddSingleton<AjkTransportSystem.API.Mobile.Services.RideNotifier>();
builder.Services.AddSingleton<AjkTransportSystem.API.Mobile.Services.RideAudit>();
builder.Services.AddSingleton<AjkTransportSystem.API.Mobile.Services.DriverLocationService>();
builder.Services.AddSingleton<AjkTransportSystem.API.Mobile.Services.RideDispatch>();
builder.Services.AddScoped<AjkTransportSystem.API.Mobile.Services.SettingsService>();
builder.Services.AddScoped<AjkTransportSystem.API.Mobile.Services.CityService>();
builder.Services.AddScoped<AjkTransportSystem.API.Mobile.Services.PaymentService>();
builder.Services.AddScoped<AjkTransportSystem.API.Mobile.Services.RideViews>();
builder.Services.AddScoped<AjkTransportSystem.API.Mobile.Services.RideService>();
builder.Services.AddScoped<AjkTransportSystem.API.Mobile.Services.AppAuthService>();
builder.Services.AddHostedService<AjkTransportSystem.API.Mobile.Services.RideStartup>();

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new Microsoft.OpenApi.Models.OpenApiInfo
    {
        Title = "AJK Transport System API",
        Version = "v1"
    });

    c.AddSecurityDefinition("Bearer", new Microsoft.OpenApi.Models.OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = Microsoft.OpenApi.Models.SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = Microsoft.OpenApi.Models.ParameterLocation.Header,
        Description = "Enter your JWT Bearer token"
    });

    c.AddSecurityRequirement(new Microsoft.OpenApi.Models.OpenApiSecurityRequirement
    {
        {
            new Microsoft.OpenApi.Models.OpenApiSecurityScheme
            {
                Reference = new Microsoft.OpenApi.Models.OpenApiReference
                {
                    Type = Microsoft.OpenApi.Models.ReferenceType.SecurityScheme,
                    Id = "Bearer"
                }
            },
            Array.Empty<string>()
        }
    });
});

// Configure Forwarded Headers for reverse proxies
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownNetworks.Clear();
    options.KnownProxies.Clear();
});

var app = builder.Build();

app.UseForwardedHeaders();

// Global unhandled exception handler logging full details without leaking secrets
app.UseExceptionHandler(errorApp =>
{
    errorApp.Run(async context =>
    {
        var logger = context.RequestServices.GetRequiredService<ILogger<Program>>();
        var exceptionHandlerFeature = context.Features.Get<Microsoft.AspNetCore.Diagnostics.IExceptionHandlerFeature>();
        
        if (exceptionHandlerFeature != null)
        {
            var ex = exceptionHandlerFeature.Error;
            logger.LogError(ex, "Unhandled exception: Type={ExceptionType}, Message={ExceptionMessage}, Path={RequestPath}, Method={RequestMethod}, InnerException={InnerException}, StackTrace={StackTrace}",
                ex.GetType().FullName,
                ex.Message,
                context.Request.Path,
                context.Request.Method,
                ex.InnerException?.Message ?? "None",
                ex.StackTrace);
        }

        context.Response.StatusCode = 500;
        context.Response.ContentType = "application/json";
        var msg = exceptionHandlerFeature?.Error?.Message ?? "Server error"; await context.Response.WriteAsync(System.Text.Json.JsonSerializer.Serialize(new { error = "Server error", message = msg }));
    });
});

// Health check endpoints (Return 200 OK without requiring authentication or DB connectivity)
app.MapGet("/", () => Results.Ok(new { status = "Online", service = "AJK Transport System API", timestamp = DateTime.UtcNow }));
app.MapGet("/health", () => Results.Ok(new { status = "Healthy", timestamp = DateTime.UtcNow }));

// CORS middleware MUST come before UseAuthentication / UseAuthorization
app.UseCors("AllowConfiguredOrigins");

// Apply EF database migrations and seed users inside a scope
using (var scope = app.Services.CreateScope())
{
    var services = scope.ServiceProvider;
    var logger = services.GetRequiredService<ILogger<Program>>();
    var context = services.GetRequiredService<AppDbContext>();

    try
    {
        logger.LogInformation("Applying EF database migrations via db.Database.Migrate()...");
        context.Database.Migrate();
        logger.LogInformation("EF migrations applied successfully.");
    }
    catch (Exception ex)
    {
        logger.LogError(ex, "Failed to apply database migrations: {FullException}", ex.ToString());
    }

    try
    {
        // Seed only if Users table is completely empty
        if (!context.Users.Any())
        {
            logger.LogInformation("Users table is empty. Checking configured seed passwords...");
            var adminPass = builder.Configuration["Seed:AdminPassword"];
            var driverPass = builder.Configuration["Seed:DriverPassword"];
            var passengerPass = builder.Configuration["Seed:PassengerPassword"];

            var usersToSeed = new List<User>();

            if (!string.IsNullOrWhiteSpace(adminPass))
            {
                usersToSeed.Add(new User
                {
                    Name = "System Admin",
                    Email = "admin@ajk.com",
                    PasswordHash = AuthService.HashPassword(adminPass),
                    Role = "Admin",
                    Status = "Active",
                    OrganizationId = null
                });
            }
            else
            {
                logger.LogWarning("Seed:AdminPassword is not set. Skipping seed for admin user.");
            }

            if (!string.IsNullOrWhiteSpace(driverPass))
            {
                usersToSeed.Add(new User
                {
                    Name = "Driver",
                    Email = "driver@ajk.com",
                    PasswordHash = AuthService.HashPassword(driverPass),
                    Role = "Driver",
                    Status = "Active",
                    OrganizationId = null
                });
            }
            else
            {
                logger.LogWarning("Seed:DriverPassword is not set. Skipping seed for driver@ajk.com.");
            }

            if (!string.IsNullOrWhiteSpace(passengerPass))
            {
                usersToSeed.Add(new User
                {
                    Name = "Test Passenger",
                    Email = "passenger@ajk.com",
                    PasswordHash = AuthService.HashPassword(passengerPass),
                    Role = "Passenger",
                    Status = "Active",
                    OrganizationId = null
                });
            }
            else
            {
                logger.LogWarning("Seed:PassengerPassword is not set. Skipping seed for passenger user.");
            }

            if (usersToSeed.Count > 0)
            {
                context.Users.AddRange(usersToSeed);
                context.SaveChanges();
                logger.LogInformation("Seeded {Count} initial user(s) into database.", usersToSeed.Count);
            }
        }
        else
        {
            logger.LogInformation("Users table already populated ({Count} users). Seed skipped.", context.Users.Count());
        }
    }
    catch (Exception ex)
    {
        logger.LogError(ex, "An error occurred while seeding users: {FullException}", ex.ToString());
    }
}

// Swagger documentation
app.UseSwagger();
app.UseSwaggerUI(c =>
{
    c.SwaggerEndpoint("/swagger/v1/swagger.json", "AJK Transport System API v1");
    c.RoutePrefix = "swagger";
});

// Respect forwarded proto behind HTTPS reverse proxy
app.Use((context, next) =>
{
    if (context.Request.Headers.TryGetValue("X-Forwarded-Proto", out var proto) && proto == "https")
    {
        context.Request.Scheme = "https";
    }
    return next();
});

// Security & rate limiting middlewares
app.UseMiddleware<AjkTransportSystem.API.Middleware.SecurityHeadersMiddleware>();
app.UseMiddleware<AjkTransportSystem.API.Middleware.RateLimitingMiddleware>();

app.UseAuthentication();
app.UseAuthorization();
app.UseMiddleware<AjkTransportSystem.API.Middleware.SessionValidationMiddleware>();
app.UseMiddleware<AjkTransportSystem.API.Middleware.AuditLoggingMiddleware>();
app.MapControllers();
app.MapHub<LiveTrackingHub>("/hubs/tracking");
app.MapHub<AjkTransportSystem.API.Mobile.Services.RideHub>("/m/hubs/rides");

app.Run();

// Deployment trigger
