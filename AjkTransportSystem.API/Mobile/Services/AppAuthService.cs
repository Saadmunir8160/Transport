using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using AjkTransportSystem.API.Data;
using AjkTransportSystem.API.Models;
using AjkTransportSystem.API.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

namespace AjkTransportSystem.API.Mobile.Services
{
    public record TokenPair(string AccessToken, string RefreshToken);

    /// <summary>
    /// Sign-in for the Android app on the API's own user accounts (Users table,
    /// same password hashing and JWT key). Every access token names a UserSession
    /// row (SessionId claim) exactly like the web login, so SessionValidationMiddleware
    /// and logout work the same. The app also gets a refresh token (only its hash
    /// is stored), rotated on every use.
    ///
    /// Sign-up and password reset are verified with a 6-digit code sent by EMAIL
    /// (the API's working SMTP); phone SMS is not wired to a provider yet.
    /// </summary>
    public class AppAuthService
    {
        public const int AccessMinutes = 30;
        public const int RefreshDays = 30;
        private static readonly string[] AppRoles = { "Passenger", "User", "Driver" };

        private readonly AppDbContext _db;
        private readonly IConfiguration _config;
        private readonly IEmailService _email;
        private readonly IWebHostEnvironment _env;
        private readonly RideAudit _audit;
        private readonly ILogger<AppAuthService> _log;

        public AppAuthService(AppDbContext db, IConfiguration config, IEmailService email, IWebHostEnvironment env, RideAudit audit, ILogger<AppAuthService> log)
        {
            _db = db;
            _config = config;
            _email = email;
            _env = env;
            _audit = audit;
            _log = log;
        }

        public static bool IsActiveStatus(string? status) => string.IsNullOrEmpty(status) || status.Equals("Active", StringComparison.OrdinalIgnoreCase);

        public static string Sha256(string s) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(s))).ToLowerInvariant();

        private static string RandomToken(int bytes = 32) => Convert.ToBase64String(RandomNumberGenerator.GetBytes(bytes)).TrimEnd('=').Replace('+', '-').Replace('/', '_');

        /// <summary>Pakistani mobile → +92XXXXXXXXXX, or null when it isn't one.</summary>
        public static string? NormalizePhone(string? raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return null;
            var digits = Regex.Replace(raw, @"\D", "");
            if (digits.StartsWith("0092")) digits = digits[4..];
            else if (digits.StartsWith("92")) digits = digits[2..];
            else if (digits.StartsWith("0")) digits = digits[1..];
            return Regex.IsMatch(digits, @"^3\d{9}$") ? "+92" + digits : null;
        }

        /// <summary>
        /// Shows the email code in the response instead of only emailing it. Development
        /// only (ASPNETCORE_ENVIRONMENT=Development and Mobile:ExposeDevCodes=true); never in production.
        /// </summary>
        private bool ExposeDevCodes => _env.IsDevelopment() && string.Equals(_config["Mobile:ExposeDevCodes"], "true", StringComparison.OrdinalIgnoreCase);

        // ------------------------------------------------------------------ tokens

        private string AccessToken(User user, int sessionId, string mode)
        {
            var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_config["Jwt:Key"]!));
            var claims = new List<Claim>
            {
                new(ClaimTypes.NameIdentifier, user.UserId.ToString()),
                new(ClaimTypes.Name, user.Name ?? ""),
                new(ClaimTypes.Email, user.Email ?? ""),
                new(ClaimTypes.Role, user.Role ?? "Passenger"),
                new("SessionId", sessionId.ToString()),
                new("mode", mode),
            };
            var token = new JwtSecurityToken(_config["Jwt:Issuer"] ?? "AjkTransportSystem", _config["Jwt:Audience"] ?? "AjkTransportSystemUsers", claims,
                expires: DateTime.UtcNow.AddMinutes(AccessMinutes), signingCredentials: new SigningCredentials(key, SecurityAlgorithms.HmacSha256));
            return new JwtSecurityTokenHandler().WriteToken(token);
        }

        private async Task<TokenPair> Issue(User user, string mode, string? ip, string? device)
        {
            var session = new UserSession
            {
                UserId = user.UserId,
                TokenHash = Guid.NewGuid().ToString(),
                IpAddress = ip,
                Device = string.IsNullOrEmpty(device) ? "AJK Transport app" : device[..Math.Min(device.Length, 200)],
                LoginTime = DateTime.UtcNow,
                LastActivity = DateTime.UtcNow,
                ExpiresAt = DateTime.UtcNow.AddDays(RefreshDays),
            };
            _db.UserSessions.Add(session);
            await _db.SaveChangesAsync();
            var refresh = RandomToken();
            _db.AppSessions.Add(new AppSession { UserSessionId = session.SessionId, UserId = user.UserId, Mode = mode, RefreshHash = Sha256(refresh), ExpiresAt = session.ExpiresAt });
            await _db.SaveChangesAsync();
            return new TokenPair(AccessToken(user, session.SessionId, mode), refresh);
        }

        private async Task<User> LoadUser(int userId) =>
            await _db.Users.IgnoreQueryFilters().FirstOrDefaultAsync(u => u.UserId == userId) ?? throw new ApiException(401, "unauthorized", "Please sign in again");

        /// <summary>The account as the app shows it (both modes).</summary>
        public async Task<object> UserView(User u)
        {
            var driver = await _db.DriverProfiles.AsNoTracking().FirstOrDefaultAsync(d => d.UserId == u.UserId);
            var docs = driver == null ? new List<DriverDocument>() : await _db.DriverDocuments.AsNoTracking().Where(d => d.DriverProfileId == driver.Id).ToListAsync();
            var rating = await new RideViews(_db).RatingOf(u.UserId);
            var pref = await _db.AppUserPreferences.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == u.UserId);
            return new
            {
                id = u.UserId.ToString(),
                name = u.Name ?? "",
                phone = u.Phone ?? "",
                email = u.Email ?? "",
                language = pref?.Language ?? (u.LanguagePreference?.StartsWith("Ur", StringComparison.OrdinalIgnoreCase) == true ? "ur" : "en"),
                cityId = pref?.CityId,
                rating = rating.Avg,
                ratingCount = rating.Count,
                modes = driver == null ? new[] { "passenger" } : new[] { "passenger", "driver" },
                driver = driver == null ? null : new
                {
                    id = driver.Id.ToString(),
                    cnic = driver.Cnic,
                    verificationStatus = driver.VerificationStatus,
                    rejectionReason = driver.RejectionReason,
                    vehicle = RideViews.Vehicle(driver),
                    documents = docs.Select(d => new { kind = d.Kind, status = d.Status }),
                },
            };
        }

        /// <summary>A new session for an account (e.g. after it became a driver).</summary>
        public async Task<object> NewSession(User u, string mode, string? ip, string? device) => await SessionResponse(u, mode, await Issue(u, mode, ip, device));

        public async Task<object> SessionResponse(User u, string mode, TokenPair t) => new
        {
            mode,
            accessToken = t.AccessToken,
            refreshToken = t.RefreshToken,
            user = await UserView(u),
        };

        // ------------------------------------------------------------------ sign-in

        public async Task<object> Login(string identifier, string password, string mode, string? ip, string? device)
        {
            if (string.IsNullOrWhiteSpace(identifier) || string.IsNullOrEmpty(password)) throw new ApiException(400, "validation_failed", "Enter your email or mobile number and password");
            User? user;
            if (identifier.Contains('@'))
            {
                var email = identifier.Trim().ToLowerInvariant();
                user = await _db.Users.IgnoreQueryFilters().FirstOrDefaultAsync(u => u.Email != null && u.Email.ToLower() == email && u.Role != "Temp");
            }
            else
            {
                var phone = NormalizePhone(identifier) ?? throw new ApiException(401, "wrong_credentials", "Mobile number or password is incorrect");
                var last10 = phone[3..];
                var candidates = await _db.Users.IgnoreQueryFilters().Where(u => u.Phone != null && u.Phone.EndsWith(last10) && u.Role != "Temp").ToListAsync();
                user = candidates.FirstOrDefault(u => NormalizePhone(u.Phone) == phone);
            }

            if (user == null || string.IsNullOrEmpty(user.PasswordHash) || !AuthService.VerifyPassword(password, user.PasswordHash))
            {
                await _audit.Write(user?.UserId, "app.login_failed", "User", user?.UserId.ToString());
                throw new ApiException(401, "wrong_credentials", "Mobile number or password is incorrect");
            }
            if (!IsActiveStatus(user.Status)) throw ApiException.Forbidden("This account is blocked. Contact support.");
            if (!AppRoles.Contains(user.Role)) throw new ApiException(403, "use_web", "Admin accounts sign in on the website");
            if (AuthService.NeedsUpgrade(user.PasswordHash))
            {
                // replace an old unsalted hash with the salted one now that the password is known
                user.PasswordHash = AuthService.HashPassword(password);
                await _db.SaveChangesAsync();
            }

            var m = mode == "driver" ? "driver" : "passenger";
            var tokens = await Issue(user, m, ip, device);
            await _audit.Write(user.UserId, "app.login", "User", user.UserId.ToString(), new { mode = m });
            return await SessionResponse(user, m, tokens);
        }

        private async Task<AppSession> ValidRefresh(string refreshToken)
        {
            var hash = Sha256(refreshToken ?? "");
            var s = await _db.AppSessions.FirstOrDefaultAsync(x => x.RefreshHash == hash);
            if (s == null || s.RevokedAt != null || s.ExpiresAt < DateTime.UtcNow) throw new ApiException(401, "unauthorized", "Please sign in again");
            var us = await _db.UserSessions.FindAsync(s.UserSessionId);
            if (us == null || us.IsRevoked) throw new ApiException(401, "unauthorized", "Please sign in again");
            return s;
        }

        /// <summary>Swaps a refresh token for a new pair (the old one stops working).</summary>
        public async Task<TokenPair> Refresh(string refreshToken)
        {
            var s = await ValidRefresh(refreshToken);
            var user = await LoadUser(s.UserId);
            if (!IsActiveStatus(user.Status)) throw new ApiException(401, "unauthorized", "This account is blocked");
            var next = RandomToken();
            var n = await _db.AppSessions.Where(x => x.Id == s.Id && x.RefreshHash == s.RefreshHash)
                .ExecuteUpdateAsync(x => x.SetProperty(a => a.RefreshHash, Sha256(next)));
            if (n == 0) throw new ApiException(401, "unauthorized", "Please sign in again");
            return new TokenPair(AccessToken(user, s.UserSessionId, s.Mode), next);
        }

        public async Task Logout(string refreshToken)
        {
            var hash = Sha256(refreshToken ?? "");
            var s = await _db.AppSessions.FirstOrDefaultAsync(x => x.RefreshHash == hash);
            if (s == null) return;
            s.RevokedAt = DateTime.UtcNow;
            var us = await _db.UserSessions.FindAsync(s.UserSessionId);
            if (us != null) us.IsRevoked = true;
            await _db.SaveChangesAsync();
        }

        /// <summary>Switches the session between passenger and driver mode (going offline first).</summary>
        public async Task<object> SwitchMode(string refreshToken, string mode)
        {
            var s = await ValidRefresh(refreshToken);
            var user = await LoadUser(s.UserId);
            var m = mode == "driver" ? "driver" : "passenger";
            var driver = await _db.DriverProfiles.FirstOrDefaultAsync(d => d.UserId == user.UserId);
            if (m == "passenger" && driver != null)
            {
                if (await _db.Rides.AnyAsync(r => r.DriverProfileId == driver.Id && (r.Status == "accepted" || r.Status == "arrived" || r.Status == "in_progress")))
                    throw ApiException.Conflict("finish_trip_first", "Finish the current trip first");
                driver.IsOnline = false;
                await _db.SaveChangesAsync();
            }
            if (m == "driver" && await _db.Rides.AnyAsync(r => r.PassengerId == user.UserId && (r.Status == "searching" || r.Status == "accepted" || r.Status == "arrived" || r.Status == "in_progress")))
                throw ApiException.Conflict("ride_in_progress", "Finish or cancel your own ride first");
            var next = RandomToken();
            s.Mode = m;
            s.RefreshHash = Sha256(next);
            await _db.SaveChangesAsync();
            return await SessionResponse(user, m, new TokenPair(AccessToken(user, s.UserSessionId, m), next));
        }

        // ------------------------------------------------------------------ email codes

        private async Task SendCode(string email, string code, string purpose)
        {
            var subject = purpose == "signup" ? "Your AJK Transport verification code" : "Your AJK Transport password reset code";
            var body = $"<div style='font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px'><h2 style='color:#0F172A'>AJK Transport</h2>"
                + $"<p>Your 6-digit code is:</p><p style='font-size:30px;font-weight:bold;letter-spacing:6px'>{code}</p>"
                + "<p style='color:#64748b;font-size:13px'>It expires in 10 minutes. If you did not ask for it, ignore this email.</p></div>";
            await _email.SendEmailAsync(email, subject, body);
        }

        private async Task<object> StartCode(AppVerification v)
        {
            var code = RandomNumberGenerator.GetInt32(100000, 1000000).ToString();
            v.CodeHash = Sha256(v.Id + code);
            v.ExpiresAt = DateTime.UtcNow.AddMinutes(10);
            _db.AppVerifications.Add(v);
            await _db.SaveChangesAsync();
            try
            {
                await SendCode(v.Email, code, v.Purpose);
            }
            catch (Exception e)
            {
                _log.LogWarning(e, "verification email failed");
                if (!ExposeDevCodes) throw new ApiException(503, "verification_unavailable", "We could not send the email code right now. Please try again later.");
            }
            return new { verificationId = v.Id.ToString(), method = "email", sentTo = MaskEmail(v.Email), devCode = ExposeDevCodes ? code : null };
        }

        private static string MaskEmail(string email)
        {
            var at = email.IndexOf('@');
            return at <= 1 ? email : email[0] + new string('•', Math.Min(6, at - 1)) + email[at..];
        }

        private async Task<AppVerification> CheckCode(string verificationId, string code, string purpose)
        {
            if (!Guid.TryParse(verificationId, out var id)) throw new ApiException(400, "invalid_code", "That code is not correct");
            var v = await _db.AppVerifications.FirstOrDefaultAsync(x => x.Id == id && x.Purpose == purpose);
            if (v == null || v.ConsumedAt != null) throw new ApiException(400, "invalid_code", "That code is not correct");
            if (v.ExpiresAt < DateTime.UtcNow) throw new ApiException(400, "code_expired", "This code has expired");
            if (v.Attempts >= 5) throw new ApiException(429, "too_many", "Too many attempts. Ask for a new code.");
            if (v.CodeHash != Sha256(v.Id + (code ?? "").Trim()))
            {
                v.Attempts++;
                await _db.SaveChangesAsync();
                throw new ApiException(400, "invalid_code", "That code is not correct");
            }
            return v;
        }

        public async Task<object> StartSignUp(string name, string email, string phoneRaw, string password, string? language)
        {
            var fields = new Dictionary<string, string>();
            name = (name ?? "").Trim();
            email = (email ?? "").Trim().ToLowerInvariant();
            if (name.Length < 2) fields["name"] = "Enter your name";
            if (!Regex.IsMatch(email, @"^[^@\s]+@[^@\s]+\.[^@\s]+$")) fields["email"] = "Enter a valid email address";
            var phone = NormalizePhone(phoneRaw);
            if (phone == null) fields["phone"] = "Enter a valid mobile number";
            if ((password ?? "").Length < 8) fields["password"] = "At least 8 characters";
            if (fields.Count > 0) throw new ApiException(400, "validation_failed", "Please check the highlighted fields", fields);

            if (await _db.Users.IgnoreQueryFilters().AnyAsync(u => u.Email != null && u.Email.ToLower() == email && u.Role != "Temp"))
                throw new ApiException(409, "email_taken", "This email is already registered. Please sign in.");
            var last10 = phone![3..];
            var phoneUsers = await _db.Users.IgnoreQueryFilters().Where(u => u.Phone != null && u.Phone.EndsWith(last10) && u.Role != "Temp").Select(u => u.Phone).ToListAsync();
            if (phoneUsers.Any(p => NormalizePhone(p) == phone)) throw new ApiException(409, "phone_taken", "This mobile number is already registered. Please sign in.");

            var recent = await _db.AppVerifications.CountAsync(v => v.Email == email && v.Purpose == "signup" && v.CreatedAt > DateTime.UtcNow.AddMinutes(-15));
            if (recent >= 5) throw new ApiException(429, "too_many", "Too many codes requested. Try again in 15 minutes.");

            return await StartCode(new AppVerification
            {
                Purpose = "signup",
                Email = email,
                Phone = phone,
                Name = name,
                PasswordHash = AuthService.HashPassword(password!),
            });
        }

        public async Task<object> CompleteSignUp(string verificationId, string code, string? ip, string? device)
        {
            var v = await CheckCode(verificationId, code, "signup");
            // someone registered the same email/phone meanwhile
            if (await _db.Users.IgnoreQueryFilters().AnyAsync(u => u.Email != null && u.Email.ToLower() == v.Email && u.Role != "Temp"))
                throw new ApiException(409, "email_taken", "This email is already registered. Please sign in.");
            var user = new User
            {
                Name = v.Name,
                Email = v.Email,
                Phone = v.Phone,
                PasswordHash = v.PasswordHash,
                Role = "Passenger",
                Status = "Active",
                LanguagePreference = "English",
            };
            _db.Users.Add(user);
            v.ConsumedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync();
            await _audit.Write(user.UserId, "app.signup", "User", user.UserId.ToString());
            return await SessionResponse(user, "passenger", await Issue(user, "passenger", ip, device));
        }

        public async Task<object> StartReset(string identifier)
        {
            var id = (identifier ?? "").Trim();
            User? user;
            if (id.Contains('@'))
            {
                var email = id.ToLowerInvariant();
                user = await _db.Users.IgnoreQueryFilters().FirstOrDefaultAsync(u => u.Email != null && u.Email.ToLower() == email && u.Role != "Temp");
            }
            else
            {
                var phone = NormalizePhone(id);
                var last10 = phone?[3..] ?? "-";
                var list = phone == null ? new List<User>() : await _db.Users.IgnoreQueryFilters().Where(u => u.Phone != null && u.Phone.EndsWith(last10) && u.Role != "Temp").ToListAsync();
                user = list.FirstOrDefault(u => NormalizePhone(u.Phone) == phone);
            }
            if (user == null || string.IsNullOrEmpty(user.Email))
                throw new ApiException(404, "account_not_found", "No account with an email address was found for this. Check it, or sign up.");
            return await StartCode(new AppVerification { Purpose = "reset", Email = user.Email.ToLowerInvariant(), Phone = user.Phone ?? "" });
        }

        public async Task<object> VerifyReset(string verificationId, string code)
        {
            var v = await CheckCode(verificationId, code, "reset");
            var token = RandomToken();
            v.ResetTokenHash = Sha256(token);
            v.ExpiresAt = DateTime.UtcNow.AddMinutes(10);
            v.ConsumedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync();
            return new { resetToken = token };
        }

        public async Task CompleteReset(string resetToken, string password)
        {
            if ((password ?? "").Length < 8) throw new ApiException(400, "validation_failed", "Please check the highlighted fields", new() { ["password"] = "At least 8 characters" });
            var hash = Sha256(resetToken ?? "");
            var v = await _db.AppVerifications.FirstOrDefaultAsync(x => x.ResetTokenHash == hash && x.Purpose == "reset");
            if (v == null || v.ExpiresAt < DateTime.UtcNow) throw new ApiException(400, "invalid_token", "This reset link has expired. Start again.");
            var user = await _db.Users.IgnoreQueryFilters().FirstOrDefaultAsync(u => u.Email != null && u.Email.ToLower() == v.Email) ?? throw ApiException.NotFound();
            user.PasswordHash = AuthService.HashPassword(password!);
            v.ResetTokenHash = null;
            // every session of the account ends
            await _db.UserSessions.Where(s => s.UserId == user.UserId).ExecuteUpdateAsync(s => s.SetProperty(x => x.IsRevoked, true));
            await _db.AppSessions.Where(s => s.UserId == user.UserId && s.RevokedAt == null).ExecuteUpdateAsync(s => s.SetProperty(x => x.RevokedAt, DateTime.UtcNow));
            await _db.SaveChangesAsync();
            await _audit.Write(user.UserId, "app.password_reset", "User", user.UserId.ToString());
        }
    }
}
