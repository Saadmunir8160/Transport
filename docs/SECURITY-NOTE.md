# Security note (branch `android-app`, 2026-12-01)

## Fixed in this branch

1. **Open user-administration endpoints**
   - **Problem:** `AuthController` had no login check on `DELETE delete-all-admins`, `DELETE delete-all-superadmins`, `DELETE delete-user/{email}`, `DELETE users/{id}`, `GET users` and `POST create-admin`. Anyone who knew the URL could delete every admin, list every user, or create an admin.
   - **Fix:** they now require a **SuperAdmin** token (`[Authorize(Roles = "SuperAdmin")]`).
   - **Also fixed:** the superadmin dashboard's delete button called `DELETE /api/Auth/{id}`, which doesn't exist. It now calls `/api/Auth/users/{id}`.
2. **Open live tracking hub**
   - **Problem:** anyone could connect to `/hubs/tracking` and send fake bus positions for any trip.
   - **Fix:** the hub now requires a signed-in user, and only the driver assigned to a trip can send its location or stop alerts.
   - **How the token travels:** the web app sends its token (`accessTokenFactory`); the API reads `access_token` from the query string for `/hubs/*`.
3. **Secrets in a public repository**
   - **Problem:** `AjkTransportSystem.API/appsettings.json` contained the real database connection string, the JWT signing key, the Gmail SMTP password and the seed account passwords.
   - **Fix:** this branch blanks them. Locally they come from `dotnet user-secrets`; on the server they must come from environment variables.

4. **The whole superadmin API was open.**
   - **Problem:** `SuperAdminController` (`/api/admin/*`, 41 actions) had its `[Authorize(Roles = "SuperAdmin")]` commented out ("Uncomment when auth is fully tested"). Anyone could call every superadmin action without signing in.
   - **Fix:** it is on again.
5. **The web dashboards didn't need a login, and the admin logins could not succeed.**
   - **Problem:** `AuthGuardService.canActivate()` always returned `true`. The superadmin and admin login pages read `res.role`, but the API answers `{ token, user: { role } }`, so the role check always failed and the token was never stored.
   - **Fix:** the guard now requires a stored, unexpired token with one of the route's roles, otherwise it opens the matching login page. Both login pages read `res.user` and store the token, like the passenger login already did.
6. **Unsalted passwords.**
   - **Problem:** passwords were stored as plain SHA-256.
   - **Fix:** new hashes are salted PBKDF2 (100,000 iterations). Old hashes still work and are replaced at the next successful login.
7. **CORS ignored the configured origins.**
   - **Problem:** `SetIsOriginAllowed` (for Vercel previews) replaced the `WithOrigins` list, so only `*.vercel.app` passed, never e.g. `http://localhost:4200`.
   - **Fix:** both are now checked.
8. **Database schema drift.**
   - **Problem:** the migrations did not create 32 columns that the models use, so a new database failed (e.g. registration: "Invalid column name 'Address'"), and the SQL Server tests could not run.
   - **Fix:** the migration `RepairModelDrift` adds what is missing (guarded, safe on a database that was fixed by hand). All 25 tests pass on a fresh database.

Tests: `AjkTransportSystem.Tests/SecurityGuardTests.cs`.

## Still open (decide per endpoint)

These controllers have **no authorization at all**, so any anonymous caller can read and change their data. Locking them needs a decision per endpoint (what passengers may read without signing in, what only a transport admin may change), so they are not changed in this branch:

`Advisories`, `AI`, `Bookings`, `Complaints`, `Compliance`, `Dashboard`, `Drivers`, `ETAInsights`, `Fares`, `Feedback`, `NewFeatures`, `Organization`, `Profile`, `Reports`, `Routes`, `RoutesStopsExtensions`, `RouteStops`, `Timings`, `Trips`, `Vehicles`, `Weather`.

Suggested rule: public read only where the passenger website needs it (routes, timings, fares, weather, advisories); every write and every admin view behind `[Authorize(Roles = "Admin,TransportAdmin,SuperAdmin")]`; a user's own data (profile, bookings, complaints) behind `[Authorize]` with an ownership check.

## What the project owner must do (before merging)

The old values are still in this public repository's history. Anyone may already have copied them, so **change them all**. Hiding them in a new commit is not enough.

1. **Gmail:** revoke the app password used for SMTP (Google Account → Security → App passwords) and create a new one.
2. **Database:** change the SQL Server password at SmarterASP.
3. **JWT key:** make a new random key of at least 32 characters. Everyone will have to sign in again.
4. **Seed passwords:** change the passwords of the seeded admin, driver and passenger accounts if those accounts exist.
5. **Server settings:** set the new values as environment variables (or the host's "connection strings / app settings" panel) on the API server. Never put them in `appsettings.json` again. ASP.NET Core reads `__` as `:`:

   | Variable | Meaning |
   |---|---|
   | `ConnectionStrings__DefaultConnection` | database connection string |
   | `Jwt__Key` | JWT signing key (32+ characters) |
   | `Smtp__Password` | Gmail app password |
   | `Seed__AdminPassword`, `Seed__DriverPassword`, `Seed__PassengerPassword` | only needed for an empty database |

Without `ConnectionStrings__DefaultConnection` and `Jwt__Key`, the API refuses to start (`Program.cs` checks both), so set them **before** this branch is deployed.

## Local development

```powershell
cd AjkTransportSystem.API
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Server=localhost\SQLEXPRESS;Database=AjkTransportDev;Trusted_Connection=True;TrustServerCertificate=True;"
dotnet user-secrets set "Jwt:Key" "<a random string of 32+ characters>"
```

User secrets are stored in your Windows profile, outside the repository.
