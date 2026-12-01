namespace AjkTransportSystem.API.Middleware;

/// <summary>
/// OWASP Fort-Knox Security Headers Middleware.
/// Protects against XSS, Clickjacking, MIME Sniffing, and Cross-Site Leaks.
/// </summary>
public class SecurityHeadersMiddleware
{
    private readonly RequestDelegate _next;

    public SecurityHeadersMiddleware(RequestDelegate next)
    {
        _next = next;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        // 1. Prevent Clickjacking
        context.Response.Headers.Append("X-Frame-Options", "DENY");

        // 2. Prevent MIME type sniffing
        context.Response.Headers.Append("X-Content-Type-Options", "nosniff");

        // 3. XSS Filter Protection
        context.Response.Headers.Append("X-XSS-Protection", "1; mode=block");

        // 4. Strict Referrer Policy
        context.Response.Headers.Append("Referrer-Policy", "strict-origin-when-cross-origin");

        // 5. Permissions Policy (Disables browser hardware probing)
        context.Response.Headers.Append("Permissions-Policy", "accelerometer=(), camera=(), microphone=(), payment=()");

        // 6. Strict Transport Security (HSTS for HTTPS)
        if (context.Request.IsHttps)
        {
            context.Response.Headers.Append("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
        }

        // 7. Remove identifying server header
        context.Response.Headers.Remove("Server");
        context.Response.Headers.Remove("X-Powered-By");

        await _next(context);
    }
}
