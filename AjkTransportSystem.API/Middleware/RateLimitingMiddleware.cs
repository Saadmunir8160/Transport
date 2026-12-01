using System.Collections.Concurrent;
using System.Net;

namespace AjkTransportSystem.API.Middleware;

/// <summary>
/// Enterprise Fort-Knox Rate Limiting Middleware.
/// Protects Auth, OTP, and sensitive API endpoints against Brute-Force, Credential Stuffing & DDoS.
/// </summary>
public class RateLimitingMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<RateLimitingMiddleware> _logger;
    private static readonly ConcurrentDictionary<string, ClientRequestHistory> _clients = new();

    private const int MaxAuthRequestsPerMinute = 15;
    private const int MaxGeneralRequestsPerMinute = 120;

    public RateLimitingMiddleware(RequestDelegate next, ILogger<RateLimitingMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        var path = context.Request.Path.Value?.ToLowerInvariant() ?? "";
        
        // Skip Swagger or health checks
        if (path.StartsWith("/swagger") || path.StartsWith("/hubs/"))
        {
            await _next(context);
            return;
        }

        var ip = GetClientIp(context);
        var key = $"{ip}:{path}";
        var isAuthEndpoint = path.Contains("/auth/") || path.Contains("/login") || path.Contains("/otp");
        var limit = isAuthEndpoint ? MaxAuthRequestsPerMinute : MaxGeneralRequestsPerMinute;

        var history = _clients.GetOrAdd(ip, _ => new ClientRequestHistory());

        if (history.IsRateLimited(limit, isAuthEndpoint))
        {
            _logger.LogWarning("SECURITY ALERT: Rate limit exceeded for IP {ClientIp} on endpoint {Path}", ip, path);
            context.Response.StatusCode = (int)HttpStatusCode.TooManyRequests;
            context.Response.ContentType = "application/json";
            await context.Response.WriteAsync("{\"error\":\"Too many requests. For security, please wait a moment before trying again.\",\"code\":429}");
            return;
        }

        await _next(context);
    }

    private static string GetClientIp(HttpContext context)
    {
        if (context.Request.Headers.TryGetValue("X-Forwarded-For", out var forwarded))
        {
            var ip = forwarded.ToString().Split(',')[0].Trim();
            if (!string.IsNullOrEmpty(ip)) return ip;
        }

        return context.Connection.RemoteIpAddress?.ToString() ?? "unknown";
    }

    private class ClientRequestHistory
    {
        private readonly List<DateTime> _authTimestamps = new();
        private readonly List<DateTime> _generalTimestamps = new();
        private readonly object _lock = new();

        public bool IsRateLimited(int limit, bool isAuth)
        {
            lock (_lock)
            {
                var now = DateTime.UtcNow;
                var list = isAuth ? _authTimestamps : _generalTimestamps;

                list.RemoveAll(t => (now - t).TotalMinutes >= 1);

                if (list.Count >= limit)
                {
                    return true;
                }

                list.Add(now);
                return false;
            }
        }
    }
}
