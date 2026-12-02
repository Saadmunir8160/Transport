using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AjkTransportSystem.API.Migrations
{
    /// <summary>
    /// The earlier migrations don't create every column the models (and the model
    /// snapshot) use, so a NEW database fails on e.g. registration ("Invalid column
    /// name 'Address'"). A database that was fixed by hand already has them. Every
    /// statement here is guarded (only adds what is missing), so this is safe on both.
    /// </summary>
    public partial class RepairModelDrift : Migration
    {
        private static string AddColumn(string table, string column, string definition) =>
            $"IF COL_LENGTH('dbo.{table}', '{column}') IS NULL ALTER TABLE [dbo].[{table}] ADD [{column}] {definition};";

        protected override void Up(MigrationBuilder migrationBuilder)
        {
            var columns = new (string Table, string Column, string Definition)[]
            {
                ("Users", "LicenseType", "nvarchar(max) NULL"),
                ("Users", "LicenseIssueDate", "datetime2 NULL"),
                ("Users", "IDNumber", "nvarchar(max) NULL"),
                ("Users", "Address", "nvarchar(max) NULL"),
                ("Users", "EmergencyContact", "nvarchar(max) NULL"),
                ("Users", "PhotoUrl", "nvarchar(max) NULL"),
                ("Users", "JoiningDate", "datetime2 NULL"),
                ("Users", "AssignedVehicleId", "int NULL"),
                ("Organizations", "Address", "nvarchar(max) NULL"),
                ("Organizations", "DefaultLanguage", "nvarchar(max) NULL"),
                ("Timings", "DefaultDriverId", "int NULL"),
                ("Timings", "ValidFrom", "datetime2 NULL"),
                ("Timings", "ValidTo", "datetime2 NULL"),
                ("Trips", "LastStopReached", "nvarchar(max) NULL"),
                ("Trips", "NextStop", "nvarchar(max) NULL"),
                ("Trips", "PredictedETA", "datetime2 NULL"),
                ("Trips", "DelayInMinutes", "int NOT NULL CONSTRAINT [DF_Trips_DelayInMinutes] DEFAULT 0"),
                ("Trips", "BookedSeats", "int NOT NULL CONSTRAINT [DF_Trips_BookedSeats] DEFAULT 0"),
                ("Trips", "CancelReason", "nvarchar(max) NULL"),
                ("Bookings", "CancelReason", "nvarchar(max) NULL"),
                ("Bookings", "PaymentStatus", "nvarchar(max) NOT NULL CONSTRAINT [DF_Bookings_PaymentStatus] DEFAULT N'Pending'"),
                ("Bookings", "TicketCode", "nvarchar(max) NOT NULL CONSTRAINT [DF_Bookings_TicketCode] DEFAULT N''"),
                ("Bookings", "IsNoShow", "bit NOT NULL CONSTRAINT [DF_Bookings_IsNoShow] DEFAULT 0"),
                ("Complaints", "VehicleId", "int NULL"),
                ("Complaints", "Type", "nvarchar(20) NOT NULL CONSTRAINT [DF_Complaints_Type] DEFAULT N'General'"),
                ("Complaints", "Severity", "nvarchar(20) NULL"),
            };
            foreach (var (t, c, d) in columns) migrationBuilder.Sql(AddColumn(t, c, d));

            // Advisories: the migrations created an older layout (Id, RouteId, RouteName,
            // ExpectedClearance, ...) than the model uses (AdvisoryId, RoadOrSegment, ...).
            migrationBuilder.Sql(@"
IF COL_LENGTH('dbo.Advisories', 'AdvisoryId') IS NULL AND COL_LENGTH('dbo.Advisories', 'Id') IS NOT NULL
    EXEC sp_rename 'dbo.Advisories.Id', 'AdvisoryId', 'COLUMN';");
            migrationBuilder.Sql(AddColumn("Advisories", "RoadOrSegment", "nvarchar(max) NOT NULL CONSTRAINT [DF_Advisories_RoadOrSegment] DEFAULT N''"));
            migrationBuilder.Sql(AddColumn("Advisories", "ExpectedReopening", "datetime2 NULL"));
            migrationBuilder.Sql(AddColumn("Advisories", "AffectedRoutes", "nvarchar(max) NOT NULL CONSTRAINT [DF_Advisories_AffectedRoutes] DEFAULT N''"));
            migrationBuilder.Sql(AddColumn("Advisories", "Source", "nvarchar(max) NOT NULL CONSTRAINT [DF_Advisories_Source] DEFAULT N''"));
            migrationBuilder.Sql(AddColumn("Advisories", "AlternativeAction", "nvarchar(max) NULL"));
            // old columns the model no longer writes must accept NULL, or every new advisory fails
            migrationBuilder.Sql(@"
DECLARE @sql nvarchar(max) = N'';
SELECT @sql = @sql + N'ALTER TABLE [dbo].[Advisories] ALTER COLUMN ' + QUOTENAME(c.name) + N' '
    + TYPE_NAME(c.user_type_id)
    + CASE WHEN TYPE_NAME(c.user_type_id) IN ('nvarchar', 'varchar', 'nchar', 'char')
           THEN N'(' + CASE WHEN c.max_length = -1 THEN N'max' ELSE CAST(CASE WHEN TYPE_NAME(c.user_type_id) LIKE 'n%' THEN c.max_length / 2 ELSE c.max_length END AS nvarchar(10)) END + N')'
           ELSE N'' END
    + N' NULL; '
FROM sys.columns c
WHERE c.object_id = OBJECT_ID('dbo.Advisories') AND c.is_nullable = 0
  AND c.name IN ('RouteId', 'RouteName', 'Severity', 'ExpectedClearance', 'OrganizationId')
  AND NOT EXISTS (SELECT 1 FROM sys.foreign_key_columns f WHERE f.parent_object_id = c.object_id AND f.parent_column_id = c.column_id);
IF @sql <> N'' EXEC sp_executesql @sql;");
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // repair only: nothing to undo (removing the columns would break the models again)
        }
    }
}
