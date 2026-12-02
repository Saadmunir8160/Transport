# What the dashboards show, and what is not built yet

Branch `android-app`, 2026-12-02. The web dashboards used to fill gaps with made-up figures (sample bookings, random seats, "Kashmir Express" rankings, 99.98 % uptime, a fixed payment OTP). They now show only data from the database. Where a feature is not built, the screen says so or shows "—".

## Real now

- **Superadmin:**
  - overview figures, the 7 and 30 day ranges, and the 30-day activity chart (new `DailyActivity` in `GET /api/admin/chart-analytics`);
  - top organizations, system alerts and analytics;
  - the audit log, from `AuditLogs`;
  - sign-ins, from `UserSessions`;
  - the drivers, vehicles, routes, trips and bookings lists;
  - your own profile and sessions.
- **System health:** the database response time, the API uptime and the disk use, all measured by the server itself.
- **Transport admin:**
  - free seats today;
  - expiring licences and vehicle documents;
  - active advisories;
  - charts for bookings per day, trips by status and the top routes.
- **Passenger:**
  - their own bookings, the next trip and recent routes;
  - the seat map (from `GET /api/passenger/trips/{id}/seats`);
  - booking through `POST /api/passenger/bookings`;
  - cancelling;
  - complaints, through new endpoints `GET` and `POST /api/passenger/complaints`.
- **Driver:**
  - the next trip's vehicle type, capacity and fitness date;
  - the road advisory for the route, from `Advisories`;
  - the transport office phone number, from the organization;
  - ticket checks against the trip's passenger list. An unknown code is now refused, instead of showing a made-up passenger.
- **Track my bus:** the map shows the bus only when its driver sends positions over `/hubs/tracking`. The simulated moving bus is gone.

## Not configured (shown as such)

| Feature | What is missing |
|---|---|
| Google Maps (app map and road-shaped routes) | Two Google keys. Until then the app shows the OpenStreetMap map and the road-network route. See `docs/GOOGLE-MAPS.md`. |
| Online payment (Easypaisa, JazzCash, card) | A gateway merchant account. Passengers book and pay at the counter. |
| SOS alerts | The `EmergencyAlerts` table does not exist in any migration, so the alert fails. The passenger then sees "call 1122 or 15". The alert never called Rescue 1122. |
| Cargo tracking | The `CargoShipments` table does not exist in any migration. |
| Failed sign-ins, anomaly detection | Failed sign-ins are not recorded. |
| Offline sync monitor | Nothing records offline sync on the server. |
| DNS and SSL checks for subdomains | No checker. `force-check` answers 501. |
| Platform settings | No settings table. `PUT /api/admin/settings` answers 501. |
| Notification rules, scheduled email reports | No background job. |
| Password reset links sent by a superadmin | Not sent. The endpoints answer 501 and point to "Forgot password". |
| ETA model monitoring | Only what the trips table holds: completed trips, and the routes with the most delay. |
| Background jobs, cache, request rate, error rate | Not measured. |
