using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

namespace AjkTransportSystem.API.Mobile
{
    // Ride-hailing (inDrive-style) tables for the AJK Transport Android app.
    // Platform-wide (no OrganizationId / tenant filter): managed by SuperAdmin.

    /// <summary>A service area with a circle (or drawn polygon) boundary.</summary>
    public class RideCity
    {
        [Key, MaxLength(40)] public string Id { get; set; } = "";
        [MaxLength(80)] public string NameEn { get; set; } = "";
        [MaxLength(80)] public string NameUr { get; set; } = "";
        [MaxLength(80)] public string Region { get; set; } = "";
        public double CenterLat { get; set; }
        public double CenterLng { get; set; }
        public int Zoom { get; set; } = 12;
        public double RadiusKm { get; set; }
        /// <summary>Optional drawn boundary: JSON [[lng, lat], ...] closed ring; null = the circle.</summary>
        public string? PolygonJson { get; set; }
        public bool Visible { get; set; } = true;
        public bool Enabled { get; set; } = true;
        public bool LocalService { get; set; } = true;
        public bool IntercityService { get; set; } = true;
        public bool PickupEnabled { get; set; } = true;
        public bool DropoffEnabled { get; set; } = true;
        /// <summary>Comma list of bike, rickshaw, car, car_ac.</summary>
        [MaxLength(80)] public string VehicleCategories { get; set; } = "bike,rickshaw,car,car_ac";
        /// <summary>fixed (nearest driver, one at a time) or offers (passenger offers a fare, drivers bid).</summary>
        [MaxLength(10)] public string BookingMode { get; set; } = "fixed";
        /// <summary>Comma list; only cash works until a gateway is configured.</summary>
        [MaxLength(60)] public string PaymentMethods { get; set; } = "cash";
        [MaxLength(20)] public string Artwork { get; set; } = "valley";
        public int SortOrder { get; set; }
    }

    /// <summary>A node of the AJK road graph.</summary>
    public class RidePlace
    {
        [Key, MaxLength(40)] public string Id { get; set; } = "";
        [MaxLength(120)] public string NameEn { get; set; } = "";
        [MaxLength(120)] public string NameUr { get; set; } = "";
        [MaxLength(60)] public string District { get; set; } = "";
        public double Lat { get; set; }
        public double Lng { get; set; }
        [MaxLength(20)] public string Kind { get; set; } = "town";
    }

    /// <summary>An edge of the AJK road graph. Length/speed null = estimated from terrain.</summary>
    public class RideRoad
    {
        [Key, MaxLength(90)] public string Id { get; set; } = "";
        [MaxLength(40)] public string FromId { get; set; } = "";
        [MaxLength(40)] public string ToId { get; set; } = "";
        [MaxLength(120)] public string Road { get; set; } = "";
        [MaxLength(10)] public string Terrain { get; set; } = "hill";
        public double? DistanceKm { get; set; }
        public double? AvgSpeedKmh { get; set; }
        public bool OneWay { get; set; }
        [MaxLength(10)] public string Status { get; set; } = "open";
        [MaxLength(200)] public string? ClosedReason { get; set; }
    }

    /// <summary>The admin's rates for one vehicle type. No row = the type can't be booked.</summary>
    public class RideFare
    {
        [Key, MaxLength(20)] public string Category { get; set; } = "";
        public double BaseFare { get; set; }
        public double PerKm { get; set; }
        public double PerMin { get; set; }
        public int MinimumFare { get; set; }
        public int? MaximumFare { get; set; }
        public int Seats { get; set; } = 1;
        public bool Active { get; set; } = true;
        /// <summary>Rates entered only for a demo: shown as "Demo rates" in the app.</summary>
        public bool IsDemo { get; set; }
        public int Version { get; set; } = 1;
        public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    }

    /// <summary>Key/value settings (bidding limits, payment switches) stored as JSON.</summary>
    public class RideSetting
    {
        [Key, MaxLength(40)] public string Key { get; set; } = "";
        public string ValueJson { get; set; } = "{}";
        public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    }

    /// <summary>A user's driver side: vehicle, verification, live status and position.</summary>
    public class DriverProfile
    {
        public int Id { get; set; }
        public int UserId { get; set; }
        [MaxLength(15)] public string Cnic { get; set; } = "";
        [MaxLength(20)] public string VehicleCategory { get; set; } = "car";
        [MaxLength(60)] public string VehicleMake { get; set; } = "";
        [MaxLength(30)] public string VehicleColour { get; set; } = "";
        [MaxLength(20)] public string VehiclePlate { get; set; } = "";
        public int? VehicleYear { get; set; }
        /// <summary>pending, approved, rejected, suspended</summary>
        [MaxLength(12)] public string VerificationStatus { get; set; } = "pending";
        [MaxLength(300)] public string? RejectionReason { get; set; }
        public DateTime? VerifiedAt { get; set; }
        public int? VerifiedBy { get; set; }
        public bool IsOnline { get; set; }
        public bool IsBusy { get; set; }
        public double? Lat { get; set; }
        public double? Lng { get; set; }
        public double Heading { get; set; }
        public DateTime? LastLocationAt { get; set; }
        public DateTime? LastTripEndedAt { get; set; }
        public int CompletedTrips { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }

    /// <summary>A verification photo (CNIC, licence, registration, photo). Files live in private storage.</summary>
    public class DriverDocument
    {
        public int Id { get; set; }
        public int DriverProfileId { get; set; }
        [MaxLength(20)] public string Kind { get; set; } = "";
        [MaxLength(200)] public string StorageKey { get; set; } = "";
        [MaxLength(40)] public string MimeType { get; set; } = "";
        public long Size { get; set; }
        [MaxLength(12)] public string Status { get; set; } = "pending";
        public DateTime UploadedAt { get; set; } = DateTime.UtcNow;
    }

    /// <summary>A priced route, valid for 5 minutes; a ride can only be requested from a quote.</summary>
    public class RideQuote
    {
        public Guid Id { get; set; } = Guid.NewGuid();
        public int PassengerId { get; set; }
        public string PickupJson { get; set; } = "";
        public string DropoffJson { get; set; } = "";
        public string RouteJson { get; set; } = "";
        /// <summary>Bookable options: category, seats, fare, limits.</summary>
        public string OptionsJson { get; set; } = "[]";
        [MaxLength(40)] public string CityId { get; set; } = "";
        public DateTime ExpiresAt { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }

    public class Ride
    {
        public Guid Id { get; set; } = Guid.NewGuid();
        public int PassengerId { get; set; }
        public int? DriverProfileId { get; set; }
        [MaxLength(20)] public string Category { get; set; } = "";
        /// <summary>searching, accepted, arrived, in_progress, completed, cancelled, no_driver</summary>
        [MaxLength(12)] public string Status { get; set; } = "searching";
        [MaxLength(40)] public string CityId { get; set; } = "";
        [MaxLength(200)] public string PickupLabel { get; set; } = "";
        public double PickupLat { get; set; }
        public double PickupLng { get; set; }
        [MaxLength(200)] public string DropoffLabel { get; set; } = "";
        public double DropoffLat { get; set; }
        public double DropoffLng { get; set; }
        public string RouteJson { get; set; } = "";
        public double RouteKm { get; set; }
        public int RouteMin { get; set; }
        public string FareEstimateJson { get; set; } = "";
        public int FareEstimateTotal { get; set; }
        public int? FareFinal { get; set; }
        /// <summary>estimate, measured (GPS) or agreed (offers mode).</summary>
        [MaxLength(10)] public string? FareBasis { get; set; }
        [MaxLength(4)] public string Pin { get; set; } = "";
        [MaxLength(80)] public string IdempotencyKey { get; set; } = "";
        [MaxLength(10)] public string BookingMode { get; set; } = "fixed";
        [MaxLength(300)] public string Comment { get; set; } = "";
        [MaxLength(12)] public string PaymentMethod { get; set; } = "cash";
        // offers mode
        public int? OfferedFare { get; set; }
        public int? OfferMin { get; set; }
        public int? OfferMax { get; set; }
        public int? CounterMax { get; set; }
        public int? AgreedFare { get; set; }
        public DateTime? FareLockedAt { get; set; }
        public int Round { get; set; }
        public DateTime? RoundEndsAt { get; set; }
        // fixed mode: the driver currently holding the offer
        public int? OfferedToDriverId { get; set; }
        public DateTime? OfferExpiresAt { get; set; }
        // lifecycle
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? AcceptedAt { get; set; }
        public DateTime? ArrivedAt { get; set; }
        public DateTime? StartedAt { get; set; }
        public DateTime? CompletedAt { get; set; }
        [MaxLength(10)] public string? CancelledBy { get; set; }
        [MaxLength(300)] public string? CancelReason { get; set; }
        // GPS-measured distance (fixed mode)
        public double MeasuredKm { get; set; }
        public double? LastTrackLat { get; set; }
        public double? LastTrackLng { get; set; }
        public DateTime? LastTrackAt { get; set; }
        // ratings
        public int? PassengerRating { get; set; }
        [MaxLength(500)] public string? PassengerFeedback { get; set; }
        public int? DriverRatingOfPassenger { get; set; }

        public LatLng Pickup => new(PickupLat, PickupLng);
        public LatLng Dropoff => new(DropoffLat, DropoffLng);
    }

    /// <summary>Which drivers were asked about a ride (offers mode) and who declined (both modes).</summary>
    [PrimaryKey(nameof(RideId), nameof(DriverProfileId))]
    public class RideDriverMark
    {
        public Guid RideId { get; set; }
        public int DriverProfileId { get; set; }
        public bool Notified { get; set; }
        public bool Declined { get; set; }
        public DateTime At { get; set; } = DateTime.UtcNow;
    }

    /// <summary>A driver's answer to an offers-mode request: accept at the offer, or counter.</summary>
    public class RideBid
    {
        public Guid Id { get; set; } = Guid.NewGuid();
        public Guid RideId { get; set; }
        public int DriverProfileId { get; set; }
        public int Amount { get; set; }
        /// <summary>accept or counter</summary>
        [MaxLength(8)] public string Kind { get; set; } = "accept";
        /// <summary>open, accepted, declined, expired, closed, withdrawn</summary>
        [MaxLength(10)] public string Status { get; set; } = "open";
        public int? EtaMin { get; set; }
        public double? ApproachKm { get; set; }
        public DateTime ExpiresAt { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }

    public class RidePayment
    {
        public Guid Id { get; set; } = Guid.NewGuid();
        public Guid RideId { get; set; }
        public int PassengerId { get; set; }
        public int DriverProfileId { get; set; }
        public int Amount { get; set; }
        [MaxLength(3)] public string Currency { get; set; } = "PKR";
        [MaxLength(12)] public string Method { get; set; } = "cash";
        /// <summary>pending, paid, failed, refunded, cancelled</summary>
        [MaxLength(10)] public string Status { get; set; } = "pending";
        /// <summary>driver_cash or gateway_inquiry: how "paid" was confirmed.</summary>
        [MaxLength(20)] public string? VerifiedVia { get; set; }
        public DateTime? PaidAt { get; set; }
        [MaxLength(120)] public string? FailureReason { get; set; }
        [MaxLength(40)] public string? TxnRef { get; set; }
        [MaxLength(80)] public string? ProviderRef { get; set; }
        /// <summary>Status history: [{at, status, by, actor, note}].</summary>
        public string EventsJson { get; set; } = "[]";
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }

    public class RideReview
    {
        public int Id { get; set; }
        public Guid RideId { get; set; }
        public int FromUserId { get; set; }
        public int ToUserId { get; set; }
        /// <summary>passenger_to_driver or driver_to_passenger</summary>
        [MaxLength(20)] public string Direction { get; set; } = "";
        public int Stars { get; set; }
        [MaxLength(500)] public string? Comment { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }

    /// <summary>A passenger's report about a ride.</summary>
    public class RideComplaint
    {
        public int Id { get; set; }
        public Guid RideId { get; set; }
        public int PassengerId { get; set; }
        [MaxLength(20)] public string Category { get; set; } = "other";
        [MaxLength(1000)] public string Message { get; set; } = "";
        /// <summary>open, in_review, resolved</summary>
        [MaxLength(10)] public string Status { get; set; } = "open";
        [MaxLength(1000)] public string? AdminNote { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }

    /// <summary>App notification inbox (bilingual).</summary>
    public class AppNotification
    {
        public int Id { get; set; }
        public int UserId { get; set; }
        [MaxLength(40)] public string Kind { get; set; } = "";
        [MaxLength(120)] public string TitleEn { get; set; } = "";
        [MaxLength(120)] public string TitleUr { get; set; } = "";
        [MaxLength(400)] public string BodyEn { get; set; } = "";
        [MaxLength(400)] public string BodyUr { get; set; } = "";
        [MaxLength(200)] public string? DataJson { get; set; }
        public bool IsRead { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }

    /// <summary>
    /// The app's refresh-token session, tied to the API's own UserSession row (which
    /// every access token names in its SessionId claim). Rotated on every refresh.
    /// </summary>
    public class AppSession
    {
        public int Id { get; set; }
        public int UserSessionId { get; set; }
        public int UserId { get; set; }
        /// <summary>passenger or driver: the side of the app this session is signed in to.</summary>
        [MaxLength(10)] public string Mode { get; set; } = "passenger";
        [MaxLength(64)] public string RefreshHash { get; set; } = "";
        public DateTime ExpiresAt { get; set; }
        public DateTime? RevokedAt { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }

    /// <summary>A pending email code (sign-up or password reset). Only the code's hash is stored.</summary>
    public class AppVerification
    {
        public Guid Id { get; set; } = Guid.NewGuid();
        /// <summary>signup or reset</summary>
        [MaxLength(10)] public string Purpose { get; set; } = "signup";
        [MaxLength(120)] public string Email { get; set; } = "";
        [MaxLength(20)] public string Phone { get; set; } = "";
        [MaxLength(100)] public string? Name { get; set; }
        [MaxLength(200)] public string? PasswordHash { get; set; }
        [MaxLength(64)] public string CodeHash { get; set; } = "";
        public int Attempts { get; set; }
        public DateTime ExpiresAt { get; set; }
        public DateTime? ConsumedAt { get; set; }
        /// <summary>After a correct reset code: a one-time token to set the new password.</summary>
        [MaxLength(64)] public string? ResetTokenHash { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }

    /// <summary>A user's chosen service city and app language (kept outside the shared Users table).</summary>
    public class AppUserPreference
    {
        [Key] public int UserId { get; set; }
        [MaxLength(40)] public string? CityId { get; set; }
        [MaxLength(2)] public string Language { get; set; } = "en";
    }

    public static class MobileModel
    {
        /// <summary>Indexes and constraints for the ride tables (called from AppDbContext).</summary>
        public static void Configure(ModelBuilder b)
        {
            b.Entity<DriverProfile>().HasIndex(d => d.UserId).IsUnique();
            b.Entity<DriverProfile>().HasIndex(d => d.VehiclePlate).IsUnique();
            b.Entity<DriverProfile>().HasIndex(d => new { d.IsOnline, d.IsBusy, d.VerificationStatus, d.VehicleCategory });
            b.Entity<DriverDocument>().HasIndex(d => new { d.DriverProfileId, d.Kind });
            b.Entity<RideQuote>().HasIndex(q => new { q.PassengerId, q.ExpiresAt });
            b.Entity<Ride>().HasIndex(r => new { r.PassengerId, r.IdempotencyKey }).IsUnique();
            b.Entity<Ride>().HasIndex(r => new { r.Status, r.BookingMode });
            b.Entity<Ride>().HasIndex(r => new { r.DriverProfileId, r.Status });
            b.Entity<Ride>().HasIndex(r => new { r.PassengerId, r.Status });
            // one open bid per driver per ride
            b.Entity<RideBid>().HasIndex(x => new { x.RideId, x.DriverProfileId }).IsUnique().HasFilter("[Status] = 'open'");
            b.Entity<RideBid>().HasIndex(x => new { x.RideId, x.Status });
            b.Entity<RidePayment>().HasIndex(p => p.RideId).IsUnique();
            b.Entity<RidePayment>().HasIndex(p => p.TxnRef).IsUnique().HasFilter("[TxnRef] IS NOT NULL");
            b.Entity<RidePayment>().HasIndex(p => new { p.Method, p.Status, p.CreatedAt });
            b.Entity<RidePayment>().HasIndex(p => p.DriverProfileId);
            b.Entity<RideReview>().HasIndex(r => new { r.RideId, r.Direction }).IsUnique();
            b.Entity<RideReview>().HasIndex(r => r.ToUserId);
            b.Entity<AppNotification>().HasIndex(n => new { n.UserId, n.CreatedAt });
            b.Entity<AppSession>().HasIndex(s => s.RefreshHash).IsUnique();
            b.Entity<AppVerification>().HasIndex(v => new { v.Email, v.Purpose });
        }
    }
}
