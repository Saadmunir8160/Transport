using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AjkTransportSystem.API.Migrations
{
    /// <inheritdoc />
    public partial class AddRideHailing : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "AppNotifications",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    Kind = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    TitleEn = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    TitleUr = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    BodyEn = table.Column<string>(type: "nvarchar(400)", maxLength: 400, nullable: false),
                    BodyUr = table.Column<string>(type: "nvarchar(400)", maxLength: 400, nullable: false),
                    DataJson = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    IsRead = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AppNotifications", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "AppSessions",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserSessionId = table.Column<int>(type: "int", nullable: false),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    Mode = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    RefreshHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    ExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    RevokedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AppSessions", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "AppUserPreferences",
                columns: table => new
                {
                    UserId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    CityId = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    Language = table.Column<string>(type: "nvarchar(2)", maxLength: 2, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AppUserPreferences", x => x.UserId);
                });

            migrationBuilder.CreateTable(
                name: "AppVerifications",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Purpose = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    Email = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Phone = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    PasswordHash = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    CodeHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Attempts = table.Column<int>(type: "int", nullable: false),
                    ExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ConsumedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ResetTokenHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AppVerifications", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "DriverDocuments",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    DriverProfileId = table.Column<int>(type: "int", nullable: false),
                    Kind = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    StorageKey = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    MimeType = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Size = table.Column<long>(type: "bigint", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(12)", maxLength: 12, nullable: false),
                    UploadedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DriverDocuments", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "DriverProfiles",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    Cnic = table.Column<string>(type: "nvarchar(15)", maxLength: 15, nullable: false),
                    VehicleCategory = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    VehicleMake = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    VehicleColour = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    VehiclePlate = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    VehicleYear = table.Column<int>(type: "int", nullable: true),
                    VerificationStatus = table.Column<string>(type: "nvarchar(12)", maxLength: 12, nullable: false),
                    RejectionReason = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    VerifiedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    VerifiedBy = table.Column<int>(type: "int", nullable: true),
                    IsOnline = table.Column<bool>(type: "bit", nullable: false),
                    IsBusy = table.Column<bool>(type: "bit", nullable: false),
                    Lat = table.Column<double>(type: "float", nullable: true),
                    Lng = table.Column<double>(type: "float", nullable: true),
                    Heading = table.Column<double>(type: "float", nullable: false),
                    LastLocationAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    LastTripEndedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CompletedTrips = table.Column<int>(type: "int", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DriverProfiles", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "RideBids",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RideId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DriverProfileId = table.Column<int>(type: "int", nullable: false),
                    Amount = table.Column<int>(type: "int", nullable: false),
                    Kind = table.Column<string>(type: "nvarchar(8)", maxLength: 8, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    EtaMin = table.Column<int>(type: "int", nullable: true),
                    ApproachKm = table.Column<double>(type: "float", nullable: true),
                    ExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RideBids", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "RideCities",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    NameEn = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    NameUr = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    Region = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    CenterLat = table.Column<double>(type: "float", nullable: false),
                    CenterLng = table.Column<double>(type: "float", nullable: false),
                    Zoom = table.Column<int>(type: "int", nullable: false),
                    RadiusKm = table.Column<double>(type: "float", nullable: false),
                    PolygonJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Visible = table.Column<bool>(type: "bit", nullable: false),
                    Enabled = table.Column<bool>(type: "bit", nullable: false),
                    LocalService = table.Column<bool>(type: "bit", nullable: false),
                    IntercityService = table.Column<bool>(type: "bit", nullable: false),
                    PickupEnabled = table.Column<bool>(type: "bit", nullable: false),
                    DropoffEnabled = table.Column<bool>(type: "bit", nullable: false),
                    VehicleCategories = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    BookingMode = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    PaymentMethods = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    Artwork = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    SortOrder = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RideCities", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "RideComplaints",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RideId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PassengerId = table.Column<int>(type: "int", nullable: false),
                    Category = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Message = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    AdminNote = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RideComplaints", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "RideDriverMarks",
                columns: table => new
                {
                    RideId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DriverProfileId = table.Column<int>(type: "int", nullable: false),
                    Notified = table.Column<bool>(type: "bit", nullable: false),
                    Declined = table.Column<bool>(type: "bit", nullable: false),
                    At = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RideDriverMarks", x => new { x.RideId, x.DriverProfileId });
                });

            migrationBuilder.CreateTable(
                name: "RideFares",
                columns: table => new
                {
                    Category = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    BaseFare = table.Column<double>(type: "float", nullable: false),
                    PerKm = table.Column<double>(type: "float", nullable: false),
                    PerMin = table.Column<double>(type: "float", nullable: false),
                    MinimumFare = table.Column<int>(type: "int", nullable: false),
                    MaximumFare = table.Column<int>(type: "int", nullable: true),
                    Seats = table.Column<int>(type: "int", nullable: false),
                    Active = table.Column<bool>(type: "bit", nullable: false),
                    IsDemo = table.Column<bool>(type: "bit", nullable: false),
                    Version = table.Column<int>(type: "int", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RideFares", x => x.Category);
                });

            migrationBuilder.CreateTable(
                name: "RidePayments",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RideId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PassengerId = table.Column<int>(type: "int", nullable: false),
                    DriverProfileId = table.Column<int>(type: "int", nullable: false),
                    Amount = table.Column<int>(type: "int", nullable: false),
                    Currency = table.Column<string>(type: "nvarchar(3)", maxLength: 3, nullable: false),
                    Method = table.Column<string>(type: "nvarchar(12)", maxLength: 12, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    VerifiedVia = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                    PaidAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    FailureReason = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    TxnRef = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    ProviderRef = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                    EventsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RidePayments", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "RidePlaces",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    NameEn = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    NameUr = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    District = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    Lat = table.Column<double>(type: "float", nullable: false),
                    Lng = table.Column<double>(type: "float", nullable: false),
                    Kind = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RidePlaces", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "RideQuotes",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PassengerId = table.Column<int>(type: "int", nullable: false),
                    PickupJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    DropoffJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    RouteJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    OptionsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    CityId = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    ExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RideQuotes", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "RideReviews",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RideId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    FromUserId = table.Column<int>(type: "int", nullable: false),
                    ToUserId = table.Column<int>(type: "int", nullable: false),
                    Direction = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Stars = table.Column<int>(type: "int", nullable: false),
                    Comment = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RideReviews", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "RideRoads",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(90)", maxLength: 90, nullable: false),
                    FromId = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    ToId = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Road = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Terrain = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    DistanceKm = table.Column<double>(type: "float", nullable: true),
                    AvgSpeedKmh = table.Column<double>(type: "float", nullable: true),
                    OneWay = table.Column<bool>(type: "bit", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    ClosedReason = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RideRoads", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Rides",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PassengerId = table.Column<int>(type: "int", nullable: false),
                    DriverProfileId = table.Column<int>(type: "int", nullable: true),
                    Category = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(12)", maxLength: 12, nullable: false),
                    CityId = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    PickupLabel = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    PickupLat = table.Column<double>(type: "float", nullable: false),
                    PickupLng = table.Column<double>(type: "float", nullable: false),
                    DropoffLabel = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    DropoffLat = table.Column<double>(type: "float", nullable: false),
                    DropoffLng = table.Column<double>(type: "float", nullable: false),
                    RouteJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    RouteKm = table.Column<double>(type: "float", nullable: false),
                    RouteMin = table.Column<int>(type: "int", nullable: false),
                    FareEstimateJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    FareEstimateTotal = table.Column<int>(type: "int", nullable: false),
                    FareFinal = table.Column<int>(type: "int", nullable: true),
                    FareBasis = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: true),
                    Pin = table.Column<string>(type: "nvarchar(4)", maxLength: 4, nullable: false),
                    IdempotencyKey = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    BookingMode = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    Comment = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: false),
                    PaymentMethod = table.Column<string>(type: "nvarchar(12)", maxLength: 12, nullable: false),
                    OfferedFare = table.Column<int>(type: "int", nullable: true),
                    OfferMin = table.Column<int>(type: "int", nullable: true),
                    OfferMax = table.Column<int>(type: "int", nullable: true),
                    CounterMax = table.Column<int>(type: "int", nullable: true),
                    AgreedFare = table.Column<int>(type: "int", nullable: true),
                    FareLockedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    Round = table.Column<int>(type: "int", nullable: false),
                    RoundEndsAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    OfferedToDriverId = table.Column<int>(type: "int", nullable: true),
                    OfferExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    AcceptedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ArrivedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    StartedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CompletedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CancelledBy = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: true),
                    CancelReason = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    MeasuredKm = table.Column<double>(type: "float", nullable: false),
                    LastTrackLat = table.Column<double>(type: "float", nullable: true),
                    LastTrackLng = table.Column<double>(type: "float", nullable: true),
                    LastTrackAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    PassengerRating = table.Column<int>(type: "int", nullable: true),
                    PassengerFeedback = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    DriverRatingOfPassenger = table.Column<int>(type: "int", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Rides", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "RideSettings",
                columns: table => new
                {
                    Key = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    ValueJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RideSettings", x => x.Key);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AppNotifications_UserId_CreatedAt",
                table: "AppNotifications",
                columns: new[] { "UserId", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_AppSessions_RefreshHash",
                table: "AppSessions",
                column: "RefreshHash",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_AppVerifications_Email_Purpose",
                table: "AppVerifications",
                columns: new[] { "Email", "Purpose" });

            migrationBuilder.CreateIndex(
                name: "IX_DriverDocuments_DriverProfileId_Kind",
                table: "DriverDocuments",
                columns: new[] { "DriverProfileId", "Kind" });

            migrationBuilder.CreateIndex(
                name: "IX_DriverProfiles_IsOnline_IsBusy_VerificationStatus_VehicleCategory",
                table: "DriverProfiles",
                columns: new[] { "IsOnline", "IsBusy", "VerificationStatus", "VehicleCategory" });

            migrationBuilder.CreateIndex(
                name: "IX_DriverProfiles_UserId",
                table: "DriverProfiles",
                column: "UserId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_DriverProfiles_VehiclePlate",
                table: "DriverProfiles",
                column: "VehiclePlate",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_RideBids_RideId_DriverProfileId",
                table: "RideBids",
                columns: new[] { "RideId", "DriverProfileId" },
                unique: true,
                filter: "[Status] = 'open'");

            migrationBuilder.CreateIndex(
                name: "IX_RideBids_RideId_Status",
                table: "RideBids",
                columns: new[] { "RideId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_RidePayments_DriverProfileId",
                table: "RidePayments",
                column: "DriverProfileId");

            migrationBuilder.CreateIndex(
                name: "IX_RidePayments_Method_Status_CreatedAt",
                table: "RidePayments",
                columns: new[] { "Method", "Status", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_RidePayments_RideId",
                table: "RidePayments",
                column: "RideId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_RidePayments_TxnRef",
                table: "RidePayments",
                column: "TxnRef",
                unique: true,
                filter: "[TxnRef] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_RideQuotes_PassengerId_ExpiresAt",
                table: "RideQuotes",
                columns: new[] { "PassengerId", "ExpiresAt" });

            migrationBuilder.CreateIndex(
                name: "IX_RideReviews_RideId_Direction",
                table: "RideReviews",
                columns: new[] { "RideId", "Direction" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_RideReviews_ToUserId",
                table: "RideReviews",
                column: "ToUserId");

            migrationBuilder.CreateIndex(
                name: "IX_Rides_DriverProfileId_Status",
                table: "Rides",
                columns: new[] { "DriverProfileId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_Rides_PassengerId_IdempotencyKey",
                table: "Rides",
                columns: new[] { "PassengerId", "IdempotencyKey" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Rides_PassengerId_Status",
                table: "Rides",
                columns: new[] { "PassengerId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_Rides_Status_BookingMode",
                table: "Rides",
                columns: new[] { "Status", "BookingMode" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AppNotifications");

            migrationBuilder.DropTable(
                name: "AppSessions");

            migrationBuilder.DropTable(
                name: "AppUserPreferences");

            migrationBuilder.DropTable(
                name: "AppVerifications");

            migrationBuilder.DropTable(
                name: "DriverDocuments");

            migrationBuilder.DropTable(
                name: "DriverProfiles");

            migrationBuilder.DropTable(
                name: "RideBids");

            migrationBuilder.DropTable(
                name: "RideCities");

            migrationBuilder.DropTable(
                name: "RideComplaints");

            migrationBuilder.DropTable(
                name: "RideDriverMarks");

            migrationBuilder.DropTable(
                name: "RideFares");

            migrationBuilder.DropTable(
                name: "RidePayments");

            migrationBuilder.DropTable(
                name: "RidePlaces");

            migrationBuilder.DropTable(
                name: "RideQuotes");

            migrationBuilder.DropTable(
                name: "RideReviews");

            migrationBuilder.DropTable(
                name: "RideRoads");

            migrationBuilder.DropTable(
                name: "Rides");

            migrationBuilder.DropTable(
                name: "RideSettings");
        }
    }
}
