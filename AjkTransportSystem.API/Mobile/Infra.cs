using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace AjkTransportSystem.API.Mobile
{
    /// <summary>
    /// An error the app understands: HTTP status plus a stable code
    /// (e.g. 409 offer_unavailable). Sent as { error: { code, message, fields } }.
    /// </summary>
    public class ApiException : Exception
    {
        public int Status { get; }
        public string Code { get; }
        public Dictionary<string, string>? Fields { get; }

        public ApiException(int status, string code, string message, Dictionary<string, string>? fields = null) : base(message)
        {
            Status = status;
            Code = code;
            Fields = fields;
        }

        public static ApiException NotFound(string message = "Not found") => new(404, "not_found", message);
        public static ApiException Conflict(string code, string message) => new(409, code, message);
        public static ApiException Forbidden(string message = "You are not allowed to do this") => new(403, "forbidden", message);
        public static ApiException BadRequest(string code, string message, Dictionary<string, string>? fields = null) => new(400, code, message, fields);
    }

    /// <summary>Turns ApiException (and invalid input) into the app's error body.</summary>
    public class MobileErrorFilter : IExceptionFilter
    {
        public void OnException(ExceptionContext context)
        {
            if (context.Exception is ApiException e)
            {
                context.Result = new ObjectResult(new { error = new { code = e.Code, message = e.Message, fields = e.Fields } }) { StatusCode = e.Status };
                context.ExceptionHandled = true;
            }
        }
    }

    /// <summary>Base for the app's endpoints (routes under /m/api/...).</summary>
    [ApiController]
    [TypeFilter(typeof(MobileErrorFilter))]
    public abstract class MobileControllerBase : ControllerBase
    {
        protected int UserId => int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : throw new ApiException(401, "unauthorized", "Please sign in again");

        protected string Mode => User.FindFirstValue("mode") ?? "passenger";

        /// <summary>Model validation errors in the app's format.</summary>
        protected static ApiException Invalid(string field, string message) =>
            new(400, "validation_failed", "Please check the highlighted fields", new Dictionary<string, string> { [field] = message });
    }

    public static class Json
    {
        public static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);

        public static string Write<T>(T value) => JsonSerializer.Serialize(value, Options);

        public static T Read<T>(string json) => JsonSerializer.Deserialize<T>(json, Options)!;

        public static long Ms(DateTime utc) => new DateTimeOffset(DateTime.SpecifyKind(utc, DateTimeKind.Utc)).ToUnixTimeMilliseconds();

        public static long? Ms(DateTime? utc) => utc == null ? null : Ms(utc.Value);
    }
}
