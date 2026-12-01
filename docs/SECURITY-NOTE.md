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

Tests: `AjkTransportSystem.Tests/SecurityGuardTests.cs`.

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
