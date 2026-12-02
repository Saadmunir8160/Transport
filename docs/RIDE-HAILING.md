# Ride-hailing module and the AJK Transport Android app

Branch `android-app`. This adds inDrive-style ride-hailing to the AJK Transport System for its Android app. The existing bus booking is not changed.

## Parts

| Part | Where |
|---|---|
| API module (C#) | `AjkTransportSystem.API/Mobile/` — routes under `/m/api`, SignalR hub `/m/hubs/rides` |
| Database | migration `AddRideHailing` (18 new tables, no changes to existing ones) |
| Android app | `AjkTransportSystem-Mobile/` — Expo SDK 58, package `pk.ajktransport.app` |
| Web admin | superadmin dashboard → **Ride-hailing (app)** (`/superadmin/view/rides`), `components/rides-admin` |

## How a ride works

1. **Quote.** The app sends pickup and drop-off. The API checks both are inside an enabled service city. It plans the route with **Dijkstra** on the AJK road graph (48 places, 56 roads, seeded on first start; distances are estimated from coordinates and terrain until an admin enters measured lengths). Each vehicle type is priced with the admin's rates. There are no built-in rates: a type without a fare can't be booked.
2. **Request.** Each city has a booking mode:
   - **Fixed fare:** the ride is offered to one driver at a time, best first, for 20 s; a decline or timeout goes to the next driver.
   - **Passenger offers a fare (inDrive-style):** the passenger offers an amount within the admin's limits. The best-ranked drivers are asked in rounds. Each driver accepts that amount or makes a counter-offer (up to the admin's ceiling, a limited number of times). Every offer reaches the passenger live, with the driver's name, rating, vehicle, ETA and price.
3. **Matching** (nearest driver):
   - eligibility: approved, online, free, right vehicle, GPS under 60 s old, not declined;
   - Haversine distance in widening rings of 3, 8 and 20 km;
   - real road ETA from Dijkstra for the 5 closest;
   - score = ETA + rating penalty − idle bonus.
4. **Accepting** is one database transaction: the ride must still be searching and the driver free. Two simultaneous accepts can never both win. In offers mode the accepted amount is **locked** as the fare.
5. **Trip.**
   - The driver can only mark "arrived" within 150 m of the pickup, with fresh GPS.
   - The trip starts with the passenger's 4-digit PIN.
   - GPS is measured during the trip, with jumps and inaccurate fixes ignored.
   - At the end the fare is the locked fare (offers mode), or the estimate or measured fare capped at +15 % (fixed mode).
6. **Payment.** **Cash only for now:** the driver confirms the cash, which marks it paid; the app can never mark a payment paid. JazzCash and Easypaisa are **NOT CONFIGURED** (they need a merchant account and the gateway's integration guide). Every status change is kept in the payment's history and the audit log.
7. **Comments** (up to 300 characters) are seen only by the passenger, the drivers asked, the assigned driver and admins.

## App accounts

- **Users table:** the app uses the API's own `Users` table, password hashing and JWT key.
- **Sign-up:** with an email code, sent by the API's SMTP.
- **Sign-in:** with email or mobile number.
- **Sessions:** every access token names a `UserSession` (like the web login). The app also gets a refresh token, stored only as a hash and rotated on every use.
- **Modes:** one account has a passenger mode and, after the driver registration (CNIC, vehicle, 5 document photos in private storage) is approved by an admin, a driver mode.
- **Development only:** with `ASPNETCORE_ENVIRONMENT=Development` and `Mobile:ExposeDevCodes=true`, the email code is also shown in the app. Never in production.

## Endpoints (all under `/m/api`)

| Area | Endpoints |
|---|---|
| Auth | `POST auth/login`, `auth/refresh`, `auth/logout`, `auth/mode`, `auth/register/start`, `auth/register/complete`, `auth/password/start`, `auth/password/verify`, `auth/password/complete` |
| Account | `GET/PATCH me`, `PATCH me/city`, `GET me/notifications`, `POST me/notifications/read`, `POST me/driver` (multipart) |
| Public | `GET health`, `GET cities`, `GET cities/resolve`, `GET maps/reverse`, `GET routing/network`, `POST routing/plan` |
| Passenger | `POST rides/quote`, `POST rides` (`Idempotency-Key` header), `GET rides/active`, `GET rides/history`, `GET rides/nearby`, `GET rides/{id}`, `POST rides/{id}/cancel`, `POST rides/{id}/rate`, `POST rides/{id}/complaint`, `GET rides/{id}/bids`, `POST rides/{id}/bids/{bidId}/accept` and `/decline`, `PATCH rides/{id}/offer` |
| Driver (driver mode) | `POST driver/online`, `POST driver/location`, `POST driver/offers/{id}/accept` and `/decline`, `GET driver/requests`, `POST driver/requests/{id}/bid` and `/dismiss`, `GET driver/trips/active`, `GET driver/trips/{id}`, `POST driver/trips/{id}/arrived`, `/start` (PIN), `/complete`, `/cash-collected`, `/cancel`, `/rate-passenger`, `GET driver/earnings` |
| Payments | `GET payments/{id}`, `POST payments/{id}/checkout` (503 until a gateway is configured), `POST payments/{id}/pay-cash` |
| Admin (SuperAdmin, Admin) | `GET admin/overview`; drivers list, detail and `verification`; `documents/{id}/file`; `rides` and `rides/{id}`; `fares` and `fares/{category}`; `settings/bidding`; `settings/payments`; `cities` and `cities/{id}`; `payments`; `complaints`; `live` |

**Errors** look like `{ "error": { "code": "offer_unavailable", "message": "…", "fields": { … } } }`.

**Hub events** (server → app):
- to passengers: `ride:update`, `ride:bid`, `ride:bidExpired`, `ride:round`, `trip:location`;
- to drivers: `ride:offer`, `ride:offerExpired`, `ride:offerWithdrawn`, `ride:request`, `ride:requestUpdated`, `ride:requestClosed`, `ride:bidDeclined`, `trip:update`;
- to both: `payment:update`, `notification`;
- to admins: `admin:tripUpdate`, `admin:driverLocation`, `admin:paymentUpdate`.

The app sends its GPS with the hub method `DriverLocation(lat, lng, heading, accuracy)`.

## Server settings

| Variable | Purpose |
|---|---|
| `ConnectionStrings__DefaultConnection`, `Jwt__Key`, `Smtp__Password` | already needed by the API (see `SECURITY-NOTE.md`) |
| `Mobile__DocumentDir` | optional: folder for driver document photos; default `App_Data/driver-documents` (private, never served directly; back it up) |
| `Mobile__ExposeDevCodes` | development only; leave unset in production |
| `GoogleMaps__ServerKey` | optional: Routes API key for road-shaped route lines (see `GOOGLE-MAPS.md`) |

On the first start the ride module creates its tables (through the migrations), seeds the AJK road network and 8 service cities, and resumes rides that were searching. Fares and bidding limits are set by an admin in **Ride-hailing (app) → Fares & bidding**.

## Checked (2026-12-01, local SQL Server Express)

- **Automated tests:** 25 pass, including the SQL Server concurrency tests and the security guards.
- **End to end over the API**, with temporary accounts deleted afterwards:
  - email-code sign-up; driver registration and approval;
  - offers mode: an offer with a comment, then the driver's counter-offer, then accept and fare lock, then wrong PIN refused, correct PIN, completion at the agreed fare, cash confirmed and paid, rating;
  - fixed mode: idempotent request; a second accept refused;
  - anonymous calls get 401, and a passenger gets 403 on admin endpoints.
- **The app** (browser build): onboarding, sign-up with the email code, the city list, the quote with fare offer and comment, the driver's counter-offer arriving live (SignalR), accept, booked, trip with PIN, completion, and "Paid" after the driver's cash confirmation.
- **The web admin page:** the same ride with offers, comment, fare lock and payment history.
- **Not checked:** a real phone (GPS, background location, camera), a real SMTP send, and the API on the SmarterASP host.
