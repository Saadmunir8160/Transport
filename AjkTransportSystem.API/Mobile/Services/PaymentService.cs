using AjkTransportSystem.API.Data;
using Microsoft.EntityFrameworkCore;

namespace AjkTransportSystem.API.Mobile.Services
{
    public record PaymentEvent(long At, string Status, string By, string? Actor, string? Note);

    /// <summary>
    /// Ride payments. Statuses: pending → paid | failed | refunded | cancelled, each
    /// change recorded in the payment's own history and the audit log and pushed
    /// to passenger, driver and admins. The app never sets a status: cash becomes
    /// paid only when the driver confirms it; digital methods (JazzCash, Easypaisa)
    /// are NOT CONFIGURED until merchant credentials and the official integration
    /// guide are available, so they can't be chosen.
    /// </summary>
    public class PaymentService
    {
        public static readonly string[] Methods = { "cash", "jazzcash", "easypaisa", "card" };

        private readonly AppDbContext _db;
        private readonly SettingsService _settings;
        private readonly RideRealtime _rt;
        private readonly RideAudit _audit;

        public PaymentService(AppDbContext db, SettingsService settings, RideRealtime rt, RideAudit audit)
        {
            _db = db;
            _settings = settings;
            _rt = rt;
            _audit = audit;
        }

        /// <summary>ready (cash), not_configured (JazzCash/Easypaisa: no merchant account yet), not_supported (card).</summary>
        public static string GatewayState(string method) => method switch
        {
            "cash" => "ready",
            "jazzcash" or "easypaisa" => "not_configured",
            _ => "not_supported",
        };

        /// <summary>Methods a passenger may choose here: offered by the city ∩ switched on ∩ gateway ready.</summary>
        public async Task<List<string>> Available(RideCity? city)
        {
            var settings = await _settings.Payments();
            var offered = city == null ? new List<string> { "cash" } : CityService.Methods(city);
            if (offered.Count == 0) offered.Add("cash");
            return Methods.Where(m => offered.Contains(m) && settings.Enabled.GetValueOrDefault(m) && GatewayState(m) == "ready").ToList();
        }

        public static object View(RidePayment p) => new
        {
            id = p.Id.ToString(),
            trip = p.RideId.ToString(),
            amount = p.Amount,
            currency = p.Currency,
            method = p.Method,
            status = p.Status,
            verifiedVia = p.VerifiedVia,
            paidAt = Json.Ms(p.PaidAt),
            failureReason = p.FailureReason,
            createdAt = Json.Ms(p.CreatedAt),
        };

        public static object ViewWithEvents(RidePayment p) => new
        {
            payment = View(p),
            events = Json.Read<List<PaymentEvent>>(p.EventsJson),
        };

        public static string FirstEvent(string status, string by, string? note) =>
            Json.Write(new List<PaymentEvent> { new(Json.Ms(DateTime.UtcNow), status, by, null, note) });

        /// <summary>The one place a payment's status changes, conditional on its current status.</summary>
        private async Task<RidePayment?> SetStatus(Guid paymentId, string[] from, string to, string by, string? actor, Action<RidePayment> extra, string? note)
        {
            var p = await _db.RidePayments.FirstOrDefaultAsync(x => x.Id == paymentId);
            if (p == null || !from.Contains(p.Status)) return null;
            var events = Json.Read<List<PaymentEvent>>(p.EventsJson);
            events.Add(new PaymentEvent(Json.Ms(DateTime.UtcNow), to, by, actor, note));
            var before = p.Status;
            p.Status = to;
            p.EventsJson = Json.Write(events);
            extra(p);
            // optimistic check: only if nobody changed the status meanwhile
            var changed = await _db.RidePayments.Where(x => x.Id == paymentId && x.Status == before)
                .ExecuteUpdateAsync(s => s.SetProperty(x => x.Status, to).SetProperty(x => x.EventsJson, p.EventsJson)
                    .SetProperty(x => x.PaidAt, p.PaidAt).SetProperty(x => x.VerifiedVia, p.VerifiedVia).SetProperty(x => x.FailureReason, p.FailureReason));
            _db.Entry(p).State = EntityState.Detached;
            if (changed == 0) return null;

            await _audit.Write(int.TryParse(actor, out var a) ? a : null, "payment.status_changed", "RidePayment", p.Id.ToString(), new { from = before, to, p.Method, p.Amount, note });
            var view = View(p);
            await _rt.ToUser(p.PassengerId, "payment:update", view);
            await _rt.ToDriver(p.DriverProfileId, "payment:update", view);
            await _rt.ToAdmins("admin:paymentUpdate", view);
            return p;
        }

        /// <summary>The driver confirms the passenger paid in cash.</summary>
        public async Task<RidePayment> MarkCashPaid(int driverProfileId, int driverUserId, Guid rideId)
        {
            var current = await _db.RidePayments.AsNoTracking().FirstOrDefaultAsync(p => p.RideId == rideId && p.DriverProfileId == driverProfileId)
                ?? throw ApiException.NotFound("Payment not found");
            if (current.Method != "cash") throw ApiException.Conflict("not_cash", "This ride is paid digitally; its status comes from the payment gateway");
            return await SetStatus(current.Id, new[] { "pending", "failed" }, "paid", "driver", driverUserId.ToString(), p =>
            {
                p.PaidAt = DateTime.UtcNow;
                p.VerifiedVia = "driver_cash";
            }, "cash collected by the driver") ?? throw ApiException.Conflict("already_collected", "Payment already recorded");
        }

        public async Task<RidePayment> Own(int passengerId, Guid paymentId) =>
            await _db.RidePayments.AsNoTracking().FirstOrDefaultAsync(p => p.Id == paymentId && p.PassengerId == passengerId)
            ?? throw ApiException.NotFound("Payment not found");

        /// <summary>A digital payment that can't go through: pay the driver in cash instead.</summary>
        public async Task<RidePayment> SwitchToCash(int passengerId, Guid paymentId)
        {
            var p = await Own(passengerId, paymentId);
            if (p.Method == "cash") return p;
            if (p.Status is not ("pending" or "failed")) throw ApiException.Conflict("bad_state", "This payment is already settled");
            var events = Json.Read<List<PaymentEvent>>(p.EventsJson);
            events.Add(new PaymentEvent(Json.Ms(DateTime.UtcNow), "pending", "passenger", passengerId.ToString(), $"switched from {p.Method} to cash"));
            var n = await _db.RidePayments.Where(x => x.Id == p.Id && (x.Status == "pending" || x.Status == "failed"))
                .ExecuteUpdateAsync(s => s.SetProperty(x => x.Method, "cash").SetProperty(x => x.Status, "pending").SetProperty(x => x.TxnRef, (string?)null)
                    .SetProperty(x => x.FailureReason, (string?)null).SetProperty(x => x.EventsJson, Json.Write(events)));
            if (n == 0) throw ApiException.Conflict("bad_state", "This payment is already settled");
            var updated = await Own(passengerId, paymentId);
            await _audit.Write(passengerId, "payment.method_changed", "RidePayment", paymentId.ToString(), new { from = p.Method, to = "cash" });
            await _rt.ToDriver(updated.DriverProfileId, "payment:update", View(updated));
            return updated;
        }

        /// <summary>Digital checkout: refused until a gateway is configured (no simulated payments).</summary>
        public async Task<object> StartCheckout(int passengerId, Guid paymentId)
        {
            var p = await Own(passengerId, paymentId);
            if (p.Method == "cash") throw ApiException.Conflict("not_digital", "Pay this ride to the driver in cash");
            if (p.Status is not ("pending" or "failed")) throw ApiException.Conflict("bad_state", "This payment is already settled");
            throw new ApiException(503, "gateway_not_configured", "This payment method is not available right now. Please pay in cash.");
        }
    }
}
