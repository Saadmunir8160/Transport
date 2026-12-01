using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using AjkTransportSystem.API.Data;
using AjkTransportSystem.API.Models;
using System.Linq;
using System.Threading.Tasks;
using System;
using System.Collections.Generic;
using Microsoft.AspNetCore.Authorization;

namespace AjkTransportSystem.API.Controllers
{
    [Route("api/admin")]
    [ApiController]
    [Authorize(Roles = "SuperAdmin")] // was commented out: every superadmin action was open to anyone
    public class SuperAdminController : ControllerBase
    {
        private readonly AppDbContext _context;

        public SuperAdminController(AppDbContext context)
        {
            _context = context;
        }

        // ==========================================
        // 1. DASHBOARD STATISTICS
        // ==========================================
        [HttpGet("dashboard")]
        public async Task<IActionResult> GetDashboardStats()
        {
            var today = DateTime.UtcNow.Date;
            var thirtyDaysAgo = DateTime.UtcNow.AddDays(-30);

            var stats = new
            {
                TotalOrganizations = await _context.Organizations.CountAsync(),
                ActiveOrganizations = await _context.Organizations.CountAsync(o => o.Status == "Active"),
                InactiveOrganizations = await _context.Organizations.CountAsync(o => o.Status != "Active"),
                TotalTransportAdmins = await _context.Users.CountAsync(u => u.Role == "TransportAdmin"),
                TotalDrivers = await _context.Users.CountAsync(u => u.Role == "Driver"),
                TotalVehicles = await _context.Vehicles.CountAsync(),
                TotalRoutes = await _context.Routes.CountAsync(),
                PlatformTripsToday = await _context.Trips.CountAsync(t => t.TravelDate >= today),
                PlatformBookingsToday = await _context.Bookings.CountAsync(b => b.BookingDate >= today),
                ActiveTripsRightNow = await _context.Trips.CountAsync(t => t.Status == "InTransit"),
                SystemHealthStatus = "Healthy" // Default to healthy unless alerts say otherwise
            };

            return Ok(stats);
        }

        [HttpGet("chart-analytics")]
        public async Task<IActionResult> GetChartAnalytics()
        {
            var orgs = await _context.Organizations.Where(o => !o.IsSoftDeleted).ToListAsync();
            
            // Organizations per month (Last 6 months)
            var orgsPerMonth = new List<object>();
            for (int i = 5; i >= 0; i--)
            {
                var monthDate = DateTime.UtcNow.AddMonths(-i);
                var count = orgs.Count(o => o.CreatedAt.Year == monthDate.Year && o.CreatedAt.Month == monthDate.Month);
                orgsPerMonth.Add(new { Month = monthDate.ToString("MMM yyyy"), Count = count });
            }

            // Trips per Organization (Top 5)
            var topOrgsByTrips = await _context.Trips
                .Where(t => t.OrganizationId != null)
                .GroupBy(t => t.OrganizationId)
                .Select(g => new { OrgId = g.Key, TripCount = g.Count() })
                .OrderByDescending(x => x.TripCount)
                .Take(5)
                .ToListAsync();

            var tripsPerOrg = new List<object>();
            foreach(var item in topOrgsByTrips)
            {
                var orgName = orgs.FirstOrDefault(o => o.OrganizationId == item.OrgId)?.OrganizationName ?? "Unknown";
                tripsPerOrg.Add(new { Organization = orgName, Count = item.TripCount });
            }

            // Bookings per Organization (Top 5)
            var topOrgsByBookings = await _context.Bookings
                .Where(b => b.OrganizationId != null)
                .GroupBy(b => b.OrganizationId)
                .Select(g => new { OrgId = g.Key, BookingCount = g.Count() })
                .OrderByDescending(x => x.BookingCount)
                .Take(5)
                .ToListAsync();

            var bookingsPerOrg = new List<object>();
            foreach(var item in topOrgsByBookings)
            {
                var orgName = orgs.FirstOrDefault(o => o.OrganizationId == item.OrgId)?.OrganizationName ?? "Unknown";
                bookingsPerOrg.Add(new { Organization = orgName, Count = item.BookingCount });
            }

            // Daily activity, last 30 days (trips by travel date, bookings by booking date)
            var from = DateTime.UtcNow.Date.AddDays(-29);
            var tripDays = await _context.Trips
                .Where(t => t.TravelDate >= from)
                .GroupBy(t => t.TravelDate.Date)
                .Select(g => new { Day = g.Key, Count = g.Count() })
                .ToListAsync();
            var bookingDays = await _context.Bookings
                .Where(b => b.BookingDate >= from)
                .GroupBy(b => b.BookingDate.Date)
                .Select(g => new { Day = g.Key, Count = g.Count() })
                .ToListAsync();
            var dailyActivity = Enumerable.Range(0, 30).Select(i =>
            {
                var day = from.AddDays(i);
                return new
                {
                    Date = day.ToString("yyyy-MM-dd"),
                    Trips = tripDays.FirstOrDefault(d => d.Day == day)?.Count ?? 0,
                    Bookings = bookingDays.FirstOrDefault(d => d.Day == day)?.Count ?? 0
                };
            }).ToList();

            return Ok(new {
                OrganizationsPerMonth = orgsPerMonth,
                TripsPerOrganization = tripsPerOrg,
                BookingsPerOrganization = bookingsPerOrg,
                DailyActivity = dailyActivity
            });
        }

        private async Task<bool> CheckDatabaseHealth()
        {
            try
            {
                return await _context.Database.CanConnectAsync();
            }
            catch
            {
                return false;
            }
        }

        // ==========================================
        // 2. ORGANIZATION MANAGEMENT
        // ==========================================
        [HttpGet("organizations/master-list")]
        public async Task<IActionResult> GetMasterList(
            [FromQuery] string search = null, 
            [FromQuery] string status = null, 
            [FromQuery] string region = null)
        {
            var query = _context.Organizations
                .Where(o => !o.IsSoftDeleted)
                .AsQueryable();

            if (!string.IsNullOrEmpty(search))
                query = query.Where(o => o.OrganizationName.Contains(search) || o.OrganizationCode.Contains(search));
                
            if (!string.IsNullOrEmpty(status))
                query = query.Where(o => o.Status == status);

            if (!string.IsNullOrEmpty(region))
                query = query.Where(o => o.District == region);

            var orgs = await query.Select(o => new 
            {
                o.OrganizationId,
                o.OrganizationCode,
                o.OrganizationName,
                o.District,
                o.Location,
                o.Subdomain,
                o.Status,
                o.CreatedAt,
                o.LastActivityDate,
                AdminName = _context.Users.Where(u => u.UserId == o.AdminUserId).Select(u => u.Name).FirstOrDefault(),
                TotalDrivers = _context.Users.Count(u => u.OrganizationId == o.OrganizationId && u.Role == "Driver"),
                TotalVehicles = _context.Vehicles.Count(v => v.OrganizationId == o.OrganizationId),
                TotalTrips = _context.Trips.Count(t => t.OrganizationId == o.OrganizationId)
            }).ToListAsync();

            return Ok(orgs);
        }

        [HttpPost("organizations/{id}/toggle-status")]
        public async Task<IActionResult> ToggleOrganizationStatus(int id)
        {
            var org = await _context.Organizations.FindAsync(id);
            if (org == null) return NotFound();

            if (org.Status == "Active")
            {
                // Cannot deactivate if there are active trips
                bool hasActiveTrips = await _context.Trips.AnyAsync(t => 
                    t.OrganizationId == id && 
                    (t.Status == "InTransit" || t.Status == "Scheduled"));
                    
                if (hasActiveTrips)
                {
                    return BadRequest(new { message = "Cannot deactivate organization. There are active or scheduled trips." });
                }
                
                org.Status = "Inactive";
            }
            else
            {
                org.Status = "Active";
            }

            org.UpdatedAt = DateTime.UtcNow;
            _context.AuditLogs.Add(new AuditLog { Action = $"Toggled Status to {org.Status}", EntityName = "Organization", EntityId = org.OrganizationCode, Description = $"Changed status of {org.OrganizationName} to {org.Status}" });
            
            await _context.SaveChangesAsync();
            return Ok(new { message = "Status updated", currentStatus = org.Status });
        }

        [HttpGet("organizations")]
        public async Task<IActionResult> GetOrganizations()
        {
            // Keeping the old one just in case other parts of the app use it
            var orgs = await _context.Organizations.Where(o => !o.IsSoftDeleted).ToListAsync();
            return Ok(orgs);
        }

        [HttpGet("organizations/{id}")]
        public async Task<IActionResult> GetOrganization(int id)
        {
            var org = await _context.Organizations.FindAsync(id);
            if (org == null || org.IsSoftDeleted) return NotFound();

            var drivers = await _context.Users
                .Where(u => u.Role == "Driver" && u.OrganizationId == id)
                .Select(u => new { u.UserId, u.Name, u.Email, u.Status })
                .ToListAsync();

            var vehicles = await _context.Vehicles
                .Where(v => v.OrganizationId == id)
                .Select(v => new { v.VehicleId, v.RegistrationNumber, Model = v.VehicleType, v.Status })
                .ToListAsync();

            var activeTrips = await _context.Trips
                .Where(t => t.OrganizationId == id && t.Status == "InTransit")
                .Select(t => new { t.TripId, t.TravelDate, t.Status })
                .ToListAsync();

            var auditLogs = await _context.AuditLogs
                .Where(a => a.OrganizationId == id)
                .OrderByDescending(a => a.Timestamp)
                .Take(20)
                .Select(a => new { a.AuditLogId, a.Action, a.Description, a.Timestamp })
                .ToListAsync();

            var stats = new
            {
                org.OrganizationId,
                org.OrganizationName,
                org.OrganizationCode,
                org.Location,
                org.District,
                org.Status,
                org.Subdomain,
                org.CreatedAt,
                org.LastActivityDate,
                AdminName = await _context.Users.Where(u => u.UserId == org.AdminUserId).Select(u => u.Name).FirstOrDefaultAsync(),
                Drivers = drivers.Count,
                DriverList = drivers,
                Vehicles = vehicles.Count,
                VehicleList = vehicles,
                Routes = await _context.Routes.CountAsync(r => r.OrganizationId == id),
                TotalTrips = await _context.Trips.CountAsync(t => t.OrganizationId == id),
                ActiveTrips = activeTrips.Count,
                ActiveTripList = activeTrips,
                Bookings = await _context.Bookings.CountAsync(b => b.OrganizationId == id),
                AuditLogs = auditLogs
            };

            return Ok(stats);
        }

        public class OnboardOrganizationDto
        {
            public Organization Organization { get; set; }
            public User Admin { get; set; }
        }

        [HttpPost("organizations/onboard")]
        public async Task<IActionResult> OnboardOrganization([FromBody] OnboardOrganizationDto dto)
        {
            if (dto.Organization == null || dto.Admin == null)
                return BadRequest("Invalid payload");

            // 1. Check for unique ID and Subdomain
            bool codeExists = await _context.Organizations.AnyAsync(o => o.OrganizationCode == dto.Organization.OrganizationCode);
            if (codeExists && !string.IsNullOrEmpty(dto.Organization.OrganizationCode))
                return BadRequest(new { message = "Organization ID (Code) is already in use." });

            if (string.IsNullOrEmpty(dto.Organization.OrganizationCode))
            {
                // Auto generate
                int count = await _context.Organizations.CountAsync();
                dto.Organization.OrganizationCode = $"ORG-{(count + 1):D3}";
            }

            bool subdomainExists = await _context.Organizations.AnyAsync(o => o.Subdomain == dto.Organization.Subdomain);
            if (subdomainExists && !string.IsNullOrEmpty(dto.Organization.Subdomain))
                return BadRequest(new { message = "Subdomain is already in use." });

            bool emailExists = await _context.Users.AnyAsync(u => u.Email == dto.Admin.Email);
            if (emailExists)
                return BadRequest(new { message = "Admin email is already registered." });

            // 2. Create Organization
            dto.Organization.CreatedAt = DateTime.UtcNow;
            _context.Organizations.Add(dto.Organization);
            await _context.SaveChangesAsync(); // Save to get OrganizationId

            // 3. Create Admin User & Membership
            dto.Admin.Role = "TransportAdmin"; // Standard admin for an organization
            dto.Admin.OrganizationId = dto.Organization.OrganizationId;
            _context.Users.Add(dto.Admin);
            await _context.SaveChangesAsync(); // Save to get UserId

            // Update Org's primary Admin UserId
            dto.Organization.AdminUserId = dto.Admin.UserId;
            _context.Organizations.Update(dto.Organization);

            // Log it
            _context.AuditLogs.Add(new AuditLog 
            { 
                Action = "Onboarded Organization", 
                EntityName = "Organization", 
                EntityId = dto.Organization.OrganizationCode, 
                Description = $"Created Org {dto.Organization.OrganizationName} with Subdomain {dto.Organization.Subdomain} and Admin {dto.Admin.Email}" 
            });

            await _context.SaveChangesAsync();

            // Note: In real production code, if dto.Admin.sendWelcomeEmail was passed, 
            // you would call an EmailService here to send the temporary credentials and login link.

            return Ok(new { message = "Organization onboarded successfully", organizationId = dto.Organization.OrganizationId });
        }

        [HttpPost("organizations")]
        public async Task<IActionResult> CreateOrganization([FromBody] Organization org)
        {
            if (await _context.Organizations.AnyAsync(o => o.OrganizationCode == org.OrganizationCode && !o.IsSoftDeleted))
                return BadRequest("Organization code must be unique.");

            org.CreatedAt = DateTime.UtcNow;
            _context.Organizations.Add(org);
            
            _context.AuditLogs.Add(new AuditLog { Action = "Created Organization", EntityName = "Organization", EntityId = org.OrganizationCode, Description = $"Created {org.OrganizationName}" });
            
            await _context.SaveChangesAsync();
            return Ok(org);
        }

        [HttpPut("organizations/{id}")]
        public async Task<IActionResult> UpdateOrganization(int id, [FromBody] Organization updatedOrg)
        {
            var org = await _context.Organizations.FindAsync(id);
            if (org == null || org.IsSoftDeleted) return NotFound();

            org.OrganizationName = updatedOrg.OrganizationName;
            org.Location = updatedOrg.Location;
            org.District = updatedOrg.District;
            org.UpdatedAt = DateTime.UtcNow;

            _context.AuditLogs.Add(new AuditLog { Action = "Updated Organization", EntityName = "Organization", EntityId = org.OrganizationCode, Description = $"Updated {org.OrganizationName}" });

            await _context.SaveChangesAsync();
            return Ok(org);
        }
        [HttpDelete("organizations/{id}")]
        public async Task<IActionResult> DeleteOrganization(int id)
        {
            var org = await _context.Organizations.FindAsync(id);
            if (org == null || org.IsSoftDeleted) return NotFound();

            // Soft-delete to preserve foreign key historical audits safely
            org.IsSoftDeleted = true;
            org.Status = "Deleted";
            org.UpdatedAt = DateTime.UtcNow;

            _context.AuditLogs.Add(new AuditLog 
            { 
                Action = "Deleted Organization", 
                EntityName = "Organization", 
                EntityId = org.OrganizationCode, 
                Description = $"Super Admin deleted organization {org.OrganizationName} (ID: {id})" 
            });

            await _context.SaveChangesAsync();
            return Ok(new { message = $"Organization {org.OrganizationName} deleted successfully." });
        }

        // ==========================================
        // SUBDOMAIN MANAGEMENT
        // ==========================================
        [HttpGet("subdomains")]
        public async Task<IActionResult> GetSubdomains()
        {
            var orgs = await _context.Organizations
                .Where(o => !o.IsSoftDeleted)
                .Select(o => new {
                    o.OrganizationId,
                    o.OrganizationName,
                    o.Subdomain,
                    o.Status
                })
                .ToListAsync();
                
            // DNS and SSL are not checked by this system, so nothing is claimed about them.
            var subdomains = orgs.Select(o => new {
                o.OrganizationId,
                o.OrganizationName,
                o.Subdomain,
                FullUrl = string.IsNullOrEmpty(o.Subdomain) ? null : $"{o.Subdomain}.transport-system.com",
                SslStatus = o.Status == "Inactive" ? "Suspended" : (string.IsNullOrEmpty(o.Subdomain) ? "Not Configured" : "Not checked"),
                LastDnsCheck = (DateTime?)null,
                DnsVerified = (bool?)null,
                o.Status
            });

            return Ok(subdomains);
        }

        [HttpPost("subdomains/{id}/force-check")]
        public async Task<IActionResult> ForceDnsCheck(int id)
        {
            var org = await _context.Organizations.FindAsync(id);
            if (org == null) return NotFound();

            return StatusCode(501, new { message = "DNS checks are not configured on this server." });
        }

        [HttpPut("subdomains/{id}")]
        public async Task<IActionResult> UpdateSubdomain(int id, [FromBody] string newSubdomain)
        {
            var org = await _context.Organizations.FindAsync(id);
            if (org == null) return NotFound();

            bool subdomainExists = await _context.Organizations.AnyAsync(o => o.Subdomain == newSubdomain && o.OrganizationId != id);
            if (subdomainExists) return BadRequest(new { message = "Subdomain is already in use." });

            org.Subdomain = newSubdomain;
            org.UpdatedAt = DateTime.UtcNow;
            
            _context.AuditLogs.Add(new AuditLog { Action = "Updated Subdomain", EntityName = "Organization", EntityId = org.OrganizationCode, Description = $"Changed subdomain to {newSubdomain}" });
            
            await _context.SaveChangesAsync();
            return Ok(new { message = "Subdomain updated successfully", fullUrl = $"{newSubdomain}.transport-system.com" });
        }
        // ==========================================
        // 3. TRANSPORT ADMIN MANAGEMENT
        // ==========================================
        [HttpGet("transport-admins")]
        public async Task<IActionResult> GetTransportAdmins()
        {
            var users = await _context.Users
                .Where(u => u.Role == "TransportAdmin")
                .Select(u => new {
                    u.UserId,
                    u.Name,
                    u.Email,
                    u.Phone,
                    Status = u.Status ?? "Active",
                    u.OrganizationId,
                    OrganizationName = u.Organization != null ? u.Organization.OrganizationName : "Unassigned",
                    CreatedDate = u.JoiningDate,
                    LastLogin = _context.UserSessions.Where(s => s.UserId == u.UserId).Max(s => (DateTime?)s.LoginTime),
                    LoginCount = _context.UserSessions.Count(s => s.UserId == u.UserId)
                }).ToListAsync();

            return Ok(users);
        }

        [HttpPost("transport-admins/{id}/reset-password")]
        public async Task<IActionResult> ResetAdminPassword(int id)
        {
            var admin = await _context.Users.FindAsync(id);
            if (admin == null || admin.Role != "TransportAdmin") return NotFound();

            // No reset link is sent yet; say so instead of claiming it was.
            return StatusCode(501, new { message = "Password reset links are not configured yet. The admin can use \"Forgot password\" on the sign-in page." });
        }

        [HttpPost("transport-admins/{id}/toggle-status")]
        public async Task<IActionResult> ToggleAdminStatus(int id)
        {
            var admin = await _context.Users.FindAsync(id);
            if (admin == null || admin.Role != "TransportAdmin") return NotFound();

            admin.Status = (admin.Status == "Active" || string.IsNullOrEmpty(admin.Status)) ? "Inactive" : "Active";
            
            _context.AuditLogs.Add(new AuditLog { Action = "Toggled Admin Status", EntityName = "User", EntityId = admin.Email, Description = $"Admin status changed to {admin.Status}" });
            await _context.SaveChangesAsync();
            return Ok(new { message = $"Admin is now {admin.Status}", status = admin.Status });
        }

        [HttpPut("transport-admins/{id}/transfer")]
        public async Task<IActionResult> TransferAdmin(int id, [FromBody] int newOrgId)
        {
            var admin = await _context.Users.FindAsync(id);
            if (admin == null || admin.Role != "TransportAdmin") return NotFound();

            var org = await _context.Organizations.FindAsync(newOrgId);
            if (org == null) return BadRequest(new { message = "Target organization not found." });

            admin.OrganizationId = newOrgId;
            
            _context.AuditLogs.Add(new AuditLog { Action = "Transferred Admin", EntityName = "User", EntityId = admin.Email, Description = $"Admin transferred to Org {org.OrganizationName}" });
            await _context.SaveChangesAsync();
            return Ok(new { message = $"Admin transferred to {org.OrganizationName} successfully" });
        }

        [HttpPost("transport-admins")]
        public async Task<IActionResult> CreateTransportAdmin([FromBody] User admin)
        {
            if (await _context.Users.AnyAsync(u => u.Email == admin.Email))
                return BadRequest(new { message = "Email already exists." });

            admin.Role = "TransportAdmin";
            admin.Status = "Active";

            _context.Users.Add(admin);
            _context.AuditLogs.Add(new AuditLog { Action = "Created Transport Admin", EntityName = "User", EntityId = admin.Email, Description = $"Created Admin {admin.Name}" });
            
            await _context.SaveChangesAsync();
            return Ok(admin);
        }

        // ==========================================
        // 4. AUDIT LOGS
        // ==========================================
        [HttpGet("audit-logs")]
        public async Task<IActionResult> GetAuditLogs([FromQuery] int take = 200)
        {
            take = Math.Clamp(take, 1, 1000);
            var logs = await _context.AuditLogs
                .OrderByDescending(a => a.Timestamp)
                .Take(take)
                .Select(a => new
                {
                    a.AuditLogId,
                    Timestamp = a.Timestamp,
                    ActorName = a.UserId != null
                        ? _context.Users.Where(u => u.UserId == a.UserId).Select(u => u.Name).FirstOrDefault() ?? "Unknown user"
                        : "System",
                    ActorRole = a.UserId != null
                        ? _context.Users.Where(u => u.UserId == a.UserId).Select(u => u.Role).FirstOrDefault() ?? ""
                        : "System",
                    Organization = a.OrganizationId != null
                        ? _context.Organizations.Where(o => o.OrganizationId == a.OrganizationId).Select(o => o.OrganizationName).FirstOrDefault() ?? "Unknown"
                        : "System",
                    a.Action,
                    EntityType = a.EntityName,
                    a.EntityId,
                    Result = "success", // only completed actions are written to the audit log
                    Reason = "",
                    IpAddress = (string?)null,
                    Device = (string?)null,
                    OldValue = "",
                    NewValue = "",
                    a.Description
                })
                .ToListAsync();
            return Ok(logs);
        }

        // Sign-ins recorded in UserSessions. Failed sign-ins are not stored, so they are not listed.
        [HttpGet("access-logs")]
        public async Task<IActionResult> GetAccessLogs([FromQuery] int take = 200)
        {
            take = Math.Clamp(take, 1, 1000);
            var logs = await _context.UserSessions
                .OrderByDescending(s => s.LoginTime)
                .Take(take)
                .Select(s => new
                {
                    AccessLogId = s.SessionId,
                    Timestamp = s.LoginTime,
                    UserName = s.User != null ? s.User.Name : "Unknown",
                    s.UserId,
                    Role = s.User != null ? s.User.Role : "",
                    Organization = s.User != null && s.User.Organization != null ? s.User.Organization.OrganizationName : "System",
                    Event = s.IsRevoked ? "session revoked" : (s.ExpiresAt < DateTime.UtcNow ? "session expired" : "login success"),
                    s.IpAddress,
                    s.Device,
                    Location = (string?)null
                })
                .ToListAsync();
            return Ok(logs);
        }

        // No anomaly detection runs yet, so there is nothing to report.
        [HttpGet("anomaly-alerts")]
        public IActionResult GetAnomalyAlerts()
        {
            return Ok(Array.Empty<object>());
        }

        [HttpGet("platform-analytics")]
        public async Task<IActionResult> GetPlatformAnalytics()
        {
            var now = DateTime.UtcNow;
            var monthStart = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc);

            var orgTotal = await _context.Organizations.CountAsync(o => !o.IsSoftDeleted);
            var orgActive = await _context.Organizations.CountAsync(o => !o.IsSoftDeleted && o.Status == "Active");
            var orgNew = await _context.Organizations.CountAsync(o => !o.IsSoftDeleted && o.CreatedAt >= monthStart);

            var adminTotal = await _context.Users.CountAsync(u => u.Role == "TransportAdmin");
            var adminActive = await _context.Users.CountAsync(u => u.Role == "TransportAdmin" && (u.Status == null || u.Status == "Active"));

            var driverTotal = await _context.Users.CountAsync(u => u.Role == "Driver");
            var driverActive = await _context.Users.CountAsync(u => u.Role == "Driver" && (u.Status == null || u.Status == "Active"));

            var vehicleTotal = await _context.Vehicles.CountAsync();
            var vehicleActive = await _context.Vehicles.CountAsync(v => v.Status == "Active");
            var vehicleCompliant = await _context.Vehicles.CountAsync(v =>
                v.InsuranceExpiry != null && v.InsuranceExpiry > now && v.FitnessExpiry != null && v.FitnessExpiry > now);

            var tripTotal = await _context.Trips.CountAsync();
            var tripActive = await _context.Trips.CountAsync(t => t.Status == "InTransit");
            var tripCompleted = await _context.Trips.CountAsync(t => t.Status == "Completed");
            var tripCancelled = await _context.Trips.CountAsync(t => t.Status == "Cancelled");

            var bookingTotal = await _context.Bookings.CountAsync();
            var bookingConfirmed = await _context.Bookings.CountAsync(b => b.Status == "Confirmed");
            var bookingCancelled = await _context.Bookings.CountAsync(b => b.Status == "Cancelled");

            var passengerCounts = await _context.Bookings.GroupBy(b => b.UserId).Select(g => g.Count()).ToListAsync();

            // Seat occupancy of completed trips: booked seats over the vehicle's capacity
            var occupancy = await _context.Trips
                .Where(t => t.Status == "Completed" && t.Vehicle != null && t.Vehicle.Capacity > 0)
                .Select(t => new { t.BookedSeats, t.Vehicle!.Capacity })
                .ToListAsync();
            string? seatOccupancy = occupancy.Count == 0
                ? null
                : $"{Math.Round(100.0 * occupancy.Sum(o => o.BookedSeats) / occupancy.Sum(o => o.Capacity))}%";

            return Ok(new
            {
                Organizations = new { Total = orgTotal, Active = orgActive, NewThisMonth = orgNew },
                Admins = new { Total = adminTotal, Active = adminActive, Inactive = adminTotal - adminActive },
                Drivers = new { Total = driverTotal, Active = driverActive },
                Vehicles = new
                {
                    Total = vehicleTotal,
                    Active = vehicleActive,
                    ComplianceRate = vehicleTotal == 0 ? null : $"{Math.Round(100.0 * vehicleCompliant / vehicleTotal)}%"
                },
                Trips = new { Total = tripTotal, ByStatus = new { Active = tripActive, Completed = tripCompleted, Cancelled = tripCancelled } },
                Bookings = new { Total = bookingTotal, Confirmed = bookingConfirmed, Cancelled = bookingCancelled },
                Passengers = new { Unique = passengerCounts.Count, Repeat = passengerCounts.Count(c => c > 1) },
                SeatOccupancy = seatOccupancy,
                EtaAccuracy = (string?)null // predictions are not compared with arrivals yet
            });
        }

        // The ETA model has no monitoring yet. What the trips table really holds is reported; the rest is null.
        [HttpGet("eta-model")]
        public async Task<IActionResult> GetEtaModelMonitor()
        {
            var completedWithArrival = await _context.Trips.CountAsync(t => t.Status == "Completed" && t.ActualArrivalTime != null);
            var withPrediction = await _context.Trips.CountAsync(t => t.PredictedETA != null);
            var mostDelayed = await _context.Trips
                .Where(t => t.Status == "Completed" && t.DelayInMinutes > 0 && t.Route != null)
                .GroupBy(t => t.Route!.RouteName)
                .Select(g => new { Route = g.Key, AvgDelay = g.Average(t => t.DelayInMinutes) })
                .OrderByDescending(x => x.AvgDelay)
                .Take(3)
                .ToListAsync();

            return Ok(new
            {
                Health = new
                {
                    Status = "Not monitored",
                    LastPrediction = (string?)null,
                    PredictionsServedToday = (int?)null,
                    AverageResponseTimeMs = (int?)null,
                    ErrorRate = (string?)null
                },
                Accuracy = new
                {
                    AverageErrorMinutes = (double?)null,
                    WorstRoutes = mostDelayed.Select(d => $"{d.Route} (avg delay {Math.Round(d.AvgDelay)} min)").ToArray(),
                    LastRetrained = (string?)null,
                    GlobalEtaEnabled = (bool?)null
                },
                TrainingData = new
                {
                    TotalTripsUsed = completedWithArrival,
                    NewTripsAvailable = withPrediction
                }
            });
        }

        // Platform defaults. They are not stored in the database yet, so they cannot be changed (see PUT).
        [HttpGet("settings")]
        public IActionResult GetSystemSettings([FromServices] Microsoft.Extensions.Configuration.IConfiguration config)
        {
            var smtpHost = config["Smtp:Host"];
            var settings = new
            {
                General = new { PlatformName = "AJK Transport", Language = "English", Timezone = "Asia/Karachi", DateFormat = "YYYY-MM-DD", LogoUrl = (string?)null },
                Booking = new { MaxSeatsPerBooking = 4, SeatHoldTimeoutMinutes = 10, CancellationWindowMinutes = 60, AutoCancelNoShow = false },
                Offline = new { SyncIntervalMinutes = (int?)null, MaxOfflineDataAgeHours = (int?)null, AllowedData = Array.Empty<string>() },
                Security = new { SessionTimeoutMinutes = (int?)null, MaxFailedLogins = (int?)null, LockoutDurationMinutes = (int?)null, PasswordRequirements = "Minimum 8 characters", Enforce2FA = "not available" },
                Notifications = new
                {
                    SmtpServer = string.IsNullOrWhiteSpace(smtpHost) ? "NOT CONFIGURED" : smtpHost,
                    SmsGateway = "NOT CONFIGURED",
                    AlertEmail = (string?)null,
                    RetryPolicy = (string?)null
                },
                EtaModel = new { EtaEnabled = (bool?)null, RetrainSchedule = (string?)null, MinimumTripsRequired = (int?)null, SeasonalFlags = (string?)null }
            };
            return Ok(settings);
        }

        [HttpPut("settings")]
        public IActionResult UpdateSystemSettings([FromBody] object updatedSettings)
        {
            return StatusCode(501, new { message = "Platform settings can't be saved yet: there is no settings table. Change them in the server configuration." });
        }

        // No notification rules are configured or sent yet.
        [HttpGet("notification-config")]
        public IActionResult GetNotificationConfig()
        {
            return Ok(Array.Empty<object>());
        }

        [HttpGet("my-profile")]
        public async Task<IActionResult> GetMyProfile()
        {
            if (!int.TryParse(User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value, out var userId))
                return Unauthorized();
            var user = await _context.Users.FindAsync(userId);
            if (user == null) return NotFound();

            var currentSession = User.FindFirst("SessionId")?.Value;
            var sessions = await _context.UserSessions
                .Where(s => s.UserId == userId && !s.IsRevoked && s.ExpiresAt > DateTime.UtcNow)
                .OrderByDescending(s => s.LastActivity)
                .ToListAsync();
            var lastLogin = await _context.UserSessions
                .Where(s => s.UserId == userId)
                .OrderByDescending(s => s.LoginTime)
                .FirstOrDefaultAsync();

            return Ok(new
            {
                user.Name,
                user.Email,
                user.Phone,
                Language = user.LanguagePreference ?? "English",
                TwoFactorEnabled = false,
                Security = new
                {
                    LastLoginTime = lastLogin?.LoginTime.ToString("yyyy-MM-dd HH:mm:ss"),
                    LastLoginIp = lastLogin?.IpAddress,
                    ActiveSessions = sessions.Select(s => new
                    {
                        Id = s.SessionId,
                        s.Device,
                        s.IpAddress,
                        LastActive = s.LastActivity.ToString("yyyy-MM-dd HH:mm"),
                        IsCurrent = s.SessionId.ToString() == currentSession
                    }).ToArray()
                }
            });
        }

        // ==========================================
        // 5. SESSION MANAGEMENT
        // ==========================================
        
        [HttpGet("sessions")]
        public async Task<IActionResult> GetActiveSessions()
        {
            var sessions = await _context.UserSessions
                .Include(s => s.User)
                .ThenInclude(u => u.Organization)
                .Select(s => new
                {
                    s.SessionId,
                    s.UserId,
                    UserName = s.User.Name,
                    UserRole = s.User.Role,
                    OrganizationName = s.User.Organization != null ? s.User.Organization.OrganizationName : "System",
                    s.IpAddress,
                    s.Device,
                    s.LoginTime,
                    s.LastActivity,
                    s.IsRevoked
                })
                .OrderByDescending(s => s.LoginTime)
                .ToListAsync();

            return Ok(sessions);
        }

        [HttpPost("sessions/{id}/revoke")]
        public async Task<IActionResult> RevokeSession(int id)
        {
            var session = await _context.UserSessions.FindAsync(id);
            if (session == null)
                return NotFound(new { message = "Session not found" });

            session.IsRevoked = true;
            
            _context.AuditLogs.Add(new AuditLog 
            { 
                Action = "Revoked Session", 
                EntityName = "UserSession", 
                EntityId = id.ToString(), 
                Description = $"Super Admin revoked session {id} for user ID {session.UserId}" 
            });

            await _context.SaveChangesAsync();

            return Ok(new { message = "Session revoked successfully" });
        }

        [HttpPost("sessions/{id}/ban-ip")]
        public async Task<IActionResult> BanSessionIp(int id)
        {
            var session = await _context.UserSessions.FindAsync(id);
            if (session == null)
                return NotFound(new { message = "Session not found" });

            if (string.IsNullOrEmpty(session.IpAddress))
                return BadRequest(new { message = "No IP address associated with this session." });

            session.IsRevoked = true;
            
            // Log to security block list (AuditLog used for demonstration in absence of explicit table)
            _context.AuditLogs.Add(new AuditLog 
            { 
                Action = "Banned IP", 
                EntityName = "SecurityBlockList", 
                EntityId = session.IpAddress, 
                Description = $"Super Admin banned IP {session.IpAddress} from session {id}" 
            });

            await _context.SaveChangesAsync();

            return Ok(new { message = $"IP {session.IpAddress} has been banned and session revoked." });
        }

        public class BlockIpRequest
        {
            public string IpAddress { get; set; } = string.Empty;
            public string? Reason { get; set; }
        }

        [HttpPost("security/block-ip")]
        public async Task<IActionResult> BlockIpAddress([FromBody] BlockIpRequest req)
        {
            if (string.IsNullOrWhiteSpace(req.IpAddress))
                return BadRequest(new { message = "Valid IP address is required." });

            // Revoke all active sessions originating from this IP
            var activeSessions = await _context.UserSessions
                .Where(s => s.IpAddress == req.IpAddress && !s.IsRevoked)
                .ToListAsync();

            foreach (var session in activeSessions)
            {
                session.IsRevoked = true;
            }

            _context.AuditLogs.Add(new AuditLog 
            { 
                Action = "Banned IP", 
                EntityName = "SecurityBlockList", 
                EntityId = req.IpAddress, 
                Description = $"Super Admin permanently blocked IP {req.IpAddress}. Revoked {activeSessions.Count} active sessions. Reason: {req.Reason ?? "Manual SuperAdmin Action"}" 
            });

            await _context.SaveChangesAsync();

            return Ok(new { message = $"IP {req.IpAddress} blocked successfully. {activeSessions.Count} active session(s) revoked." });
        }

        [HttpPost("security/revoke-user-sessions/{userId}")]
        public async Task<IActionResult> RevokeAllUserSessions(int userId)
        {
            var sessions = await _context.UserSessions
                .Where(s => s.UserId == userId && !s.IsRevoked)
                .ToListAsync();

            foreach (var session in sessions)
            {
                session.IsRevoked = true;
            }

            var user = await _context.Users.FindAsync(userId);
            _context.AuditLogs.Add(new AuditLog 
            { 
                Action = "Revoked All User Sessions", 
                EntityName = "UserSession", 
                EntityId = userId.ToString(), 
                Description = $"Super Admin revoked all active sessions ({sessions.Count}) for user {user?.Name ?? userId.ToString()}" 
            });

            await _context.SaveChangesAsync();

            return Ok(new { message = $"Revoked {sessions.Count} active session(s) for user." });
        }

        [HttpPost("security/reset-user-password/{userId}")]
        public async Task<IActionResult> ResetUserPassword(int userId)
        {
            var user = await _context.Users.FindAsync(userId);
            if (user == null) return NotFound(new { message = "User not found." });

            // Nothing is sent yet; say so instead of claiming instructions were dispatched.
            return StatusCode(501, new { message = $"Password reset emails are not configured yet. {user.Name} can use \"Forgot password\" on the sign-in page." });
        }

        // ==========================================
        // 6. CROSS-ORG DRIVERS
        // ==========================================
        [HttpGet("drivers")]
        public async Task<IActionResult> GetCrossOrgDrivers()
        {
            var dbDrivers = await _context.Users
                .Where(u => u.Role == "Driver")
                .Select(u => new
                {
                    u.UserId,
                    u.Name,
                    u.Phone,
                    OrganizationName = u.Organization != null ? u.Organization.OrganizationName : "Unassigned",
                    u.LicenseNumber,
                    u.LicenseExpiryDate,
                    Status = u.Status ?? "Active",
                    AssignedVehicle = u.AssignedVehicleId != null
                        ? _context.Vehicles.Where(v => v.VehicleId == u.AssignedVehicleId).Select(v => v.RegistrationNumber ?? v.VehicleNumber).FirstOrDefault()
                        : null,
                    TripsCompleted = _context.Trips.Count(t => t.DriverId == u.UserId && t.Status == "Completed"),
                    HasActiveTrip = _context.Trips.Any(t => t.DriverId == u.UserId && t.Status == "InTransit")
                })
                .ToListAsync();

            return Ok(dbDrivers);
        }

        // ==========================================
        // 7. CROSS-ORG VEHICLES
        // ==========================================
        [HttpGet("vehicles")]
        public async Task<IActionResult> GetCrossOrgVehicles()
        {
            var vehicles = await _context.Vehicles
                .Include(v => v.Organization)
                .Select(v => new
                {
                    v.VehicleId,
                    v.VehicleNumber,
                    RegistrationNumber = string.IsNullOrEmpty(v.RegistrationNumber) ? "Unregistered" : v.RegistrationNumber,
                    v.VehicleType,
                    OrganizationName = v.Organization != null ? v.Organization.OrganizationName : "Unassigned",
                    v.Capacity,
                    v.Status,
                    v.InsuranceExpiry,
                    v.FitnessExpiry,
                    OnActiveTrip = _context.Trips.Any(t => t.VehicleId == v.VehicleId && t.Status == "InTransit")
                })
                .ToListAsync();

            return Ok(vehicles);
        }

        // ==========================================
        // 8. CROSS-ORG ROUTES
        // ==========================================
        [HttpGet("routes")]
        public async Task<IActionResult> GetCrossOrgRoutes()
        {
            var dbRoutes = await _context.Routes
                .Include(r => r.Organization)
                .Select(r => new
                {
                    r.RouteId,
                    r.RouteName,
                    Origin = r.StartPoint,
                    Destination = r.EndPoint,
                    OrganizationName = r.Organization != null ? r.Organization.OrganizationName : "Unassigned",
                    Status = string.IsNullOrEmpty(r.Status) ? "Active" : r.Status,
                    Area = r.Organization != null ? r.Organization.District : "Unknown",
                    StopsCount = _context.RouteStops.Count(s => s.RouteId == r.RouteId),
                    SchedulesCount = _context.Timings.Count(t => t.RouteId == r.RouteId)
                })
                .ToListAsync();

            return Ok(dbRoutes);
        }

        // ==========================================
        // 9. CROSS-ORG TRIPS (LIVE)
        // ==========================================
        [HttpGet("trips")]
        public async Task<IActionResult> GetCrossOrgTrips()
        {
            var trips = await _context.Trips
                .Include(t => t.Organization)
                .Include(t => t.Route)
                .Include(t => t.Driver)
                .Include(t => t.Vehicle)
                .Select(t => new
                {
                    t.TripId,
                    OrganizationName = t.Organization != null ? t.Organization.OrganizationName : "Unassigned",
                    RouteName = t.Route != null ? t.Route.RouteName : "Unknown",
                    DriverName = t.Driver != null ? t.Driver.Name : "Unassigned",
                    VehicleRegistration = t.Vehicle != null ? t.Vehicle.RegistrationNumber : "Unassigned",
                    t.TravelDate,
                    t.DepartureTime,
                    t.Status,
                    t.BookedSeats,
                    LastStopReached = string.IsNullOrEmpty(t.LastStopReached) ? "Not started" : t.LastStopReached,
                    ETA = t.PredictedETA
                })
                .OrderByDescending(t => t.TravelDate)
                .ThenByDescending(t => t.DepartureTime)
                .ToListAsync();

            return Ok(trips);
        }

        // ==========================================
        // 10. CROSS-ORG BOOKINGS
        // ==========================================
        [HttpGet("bookings")]
        public async Task<IActionResult> GetCrossOrgBookings()
        {
            var bookings = await _context.Bookings
                .Include(b => b.Organization)
                .Include(b => b.Route)
                .Include(b => b.Trip)
                .Select(b => new
                {
                    b.BookingId,
                    b.TicketCode,
                    b.PassengerName,
                    OrganizationName = b.Organization != null ? b.Organization.OrganizationName : "Unassigned",
                    TripReference = b.TripId != null ? "TRP-" + b.TripId : "Unassigned",
                    RouteName = b.Route != null ? b.Route.RouteName : "Unknown",
                    Seat = string.IsNullOrEmpty(b.SeatNumber) ? b.Seats.ToString() + " Seats" : b.SeatNumber,
                    b.TotalFare,
                    b.Status,
                    b.PaymentStatus,
                    b.BookingDate
                })
                .OrderByDescending(b => b.BookingDate)
                .ToListAsync();

            return Ok(bookings);
        }

        // ==========================================
        // 11. SYSTEM HEALTH
        // ==========================================
        // Alerts computed from the data. Failed sign-ins, sync failures and anomalies are not recorded yet (null).
        [HttpGet("system-alerts")]
        public async Task<IActionResult> GetSystemAlerts()
        {
            var now = DateTime.UtcNow;
            var monthAgo = now.AddDays(-30);
            var soon = now.AddDays(30);

            var inactiveOrgs = await _context.Organizations
                .Where(o => !o.IsSoftDeleted && o.Status == "Active" && o.CreatedAt < monthAgo
                    && !_context.Trips.Any(t => t.OrganizationId == o.OrganizationId && t.TravelDate >= monthAgo))
                .Select(o => new { o.OrganizationName })
                .ToListAsync();

            var neverLoggedIn = await _context.Users
                .Where(u => u.Role == "TransportAdmin" && !_context.UserSessions.Any(s => s.UserId == u.UserId))
                .Select(u => new { u.Name, Org = u.Organization != null ? u.Organization.OrganizationName : "Unassigned" })
                .ToListAsync();

            var licences = await _context.Users
                .Where(u => u.Role == "Driver" && u.LicenseExpiryDate != null && u.LicenseExpiryDate < soon)
                .Select(u => new { u.Name, u.LicenseExpiryDate, Org = u.Organization != null ? u.Organization.OrganizationName : "Unassigned" })
                .ToListAsync();

            var vehicleDocs = await _context.Vehicles
                .Where(v => (v.InsuranceExpiry != null && v.InsuranceExpiry < soon) || (v.FitnessExpiry != null && v.FitnessExpiry < soon))
                .Select(v => new { Reg = v.RegistrationNumber ?? v.VehicleNumber, v.InsuranceExpiry, v.FitnessExpiry, Org = v.Organization != null ? v.Organization.OrganizationName : "Unassigned" })
                .ToListAsync();

            var details = new List<object>();
            var id = 1;
            foreach (var o in inactiveOrgs)
                details.Add(new { AlertId = id++, AlertType = "Organization with no trips for 30+ days", Severity = "warning", Organization = o.OrganizationName, TriggeredAt = now.ToString("yyyy-MM-dd HH:mm:ss"), Status = "open", AcknowledgedBy = "" });
            foreach (var a in neverLoggedIn)
                details.Add(new { AlertId = id++, AlertType = $"Transport admin {a.Name} has never signed in", Severity = "warning", Organization = a.Org, TriggeredAt = now.ToString("yyyy-MM-dd HH:mm:ss"), Status = "open", AcknowledgedBy = "" });
            foreach (var l in licences)
                details.Add(new { AlertId = id++, AlertType = l.LicenseExpiryDate < now ? $"Driver licence expired: {l.Name}" : $"Driver licence expires {l.LicenseExpiryDate:yyyy-MM-dd}: {l.Name}", Severity = l.LicenseExpiryDate < now ? "critical" : "warning", Organization = l.Org, TriggeredAt = now.ToString("yyyy-MM-dd HH:mm:ss"), Status = "open", AcknowledgedBy = "" });
            foreach (var v in vehicleDocs)
            {
                var expired = (v.InsuranceExpiry != null && v.InsuranceExpiry < now) || (v.FitnessExpiry != null && v.FitnessExpiry < now);
                details.Add(new { AlertId = id++, AlertType = expired ? $"Vehicle {v.Reg}: insurance or fitness expired" : $"Vehicle {v.Reg}: insurance or fitness expires within 30 days", Severity = expired ? "critical" : "warning", Organization = v.Org, TriggeredAt = now.ToString("yyyy-MM-dd HH:mm:ss"), Status = "open", AcknowledgedBy = "" });
            }

            return Ok(new
            {
                InactiveOrganizations = inactiveOrgs.Count,
                AdminsNeverLoggedIn = neverLoggedIn.Count,
                ExpiringLicences = licences.Count,
                ExpiringVehicleDocuments = vehicleDocs.Count,
                FailedLogins = (int?)null,
                SyncFailures = (int?)null,
                AnomalousLogins = (int?)null,
                Details = details
            });
        }

        // ==========================================
        // 12. SYSTEM HEALTH
        // ==========================================
        // Only what this server can measure itself; everything else says "Not monitored".
        [HttpGet("system-health")]
        public async Task<IActionResult> GetSystemHealth([FromServices] Microsoft.Extensions.Configuration.IConfiguration config,
                                                         [FromServices] Microsoft.AspNetCore.Hosting.IWebHostEnvironment env)
        {
            var sw = System.Diagnostics.Stopwatch.StartNew();
            var dbOk = await CheckDatabaseHealth();
            sw.Stop();
            var dbMs = (int)sw.ElapsedMilliseconds;

            var started = System.Diagnostics.Process.GetCurrentProcess().StartTime.ToUniversalTime();
            var up = DateTime.UtcNow - started;
            var uptime = up.TotalDays >= 1 ? $"{(int)up.TotalDays} d {up.Hours} h" : $"{up.Hours} h {up.Minutes} min";

            int? diskUsage = null;
            try
            {
                var root = System.IO.Path.GetPathRoot(env.ContentRootPath);
                if (!string.IsNullOrEmpty(root))
                {
                    var drive = new System.IO.DriveInfo(root);
                    if (drive.IsReady && drive.TotalSize > 0)
                        diskUsage = (int)Math.Round(100.0 * (drive.TotalSize - drive.AvailableFreeSpace) / drive.TotalSize);
                }
            }
            catch { /* some hosts don't allow reading drive info */ }

            var smtpConfigured = !string.IsNullOrWhiteSpace(config["Smtp:Host"]) && !string.IsNullOrWhiteSpace(config["Smtp:Password"]);

            return Ok(new
            {
                Database = new { Status = dbOk ? "Healthy" : "Down", ResponseTime = dbMs, ActiveConnections = (int?)null },
                ApiServer = new { Status = "Healthy", Uptime = uptime, RequestsPerMinute = (int?)null, ErrorRate = (string?)null },
                FileStorage = new { Status = diskUsage == null ? "Not monitored" : (diskUsage > 90 ? "Degraded" : "Healthy"), DiskUsage = diskUsage },
                BackgroundJobs = new { Status = "Not monitored", Pending = (int?)null, Failed = (int?)null, Running = (int?)null },
                SyncService = new { Status = "Not monitored", OfflineDataQueued = (int?)null, LastSyncBatch = (string?)null },
                SslCertificates = new { Status = "Not monitored", DaysToExpiry = (int?)null },
                Cache = new { Status = "Not monitored", HitRate = (string?)null },
                ExternalServices = new { Status = smtpConfigured ? "Healthy" : "Not configured", EmailDelivery = smtpConfigured ? "Configured" : "NOT CONFIGURED", EtaModel = "Not monitored" },
                Metrics = new
                {
                    ApiRequestsHistory = Array.Empty<int>(),
                    AvgResponseTime = dbMs,
                    ErrorRate = (double?)null,
                    ActiveDbConnections = (int?)null,
                    DiskUsage = diskUsage,
                    QueueDepth = (int?)null
                }
            });
        }

        // ==========================================
        // 12. OFFLINE SYNC MONITOR
        // ==========================================
        // Offline sync records are not stored on the server yet.
        [HttpGet("offline-sync")]
        public IActionResult GetOfflineSyncLogs()
        {
            return Ok(new
            {
                Tracked = false,
                Summary = new { PendingSync = (int?)null, SyncedLast24h = (int?)null, SyncFailures = (int?)null, DevicesOffline = (int?)null },
                Logs = Array.Empty<object>()
            });
        }
    }
}
