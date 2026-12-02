# AJK Transport — Android app

One Android app with two modes: **passenger** (book a ride, offer your fare, track the driver, pay cash) and **driver** (go online, get requests, accept or counter, run the trip with GPS and PIN). It talks to the AJK Transport API's mobile module (`/m/api`, SignalR `/m/hubs/rides`); see `../docs/RIDE-HAILING.md`.

- Expo SDK 58, React Native, Expo Router; Google Maps when built with `GOOGLE_MAPS_ANDROID_KEY` (see `../docs/GOOGLE-MAPS.md`), otherwise MapLibre with OpenStreetMap tiles
- English and Urdu (right-to-left), light and dark themes
- npm workspace: `apps/mobile` (the app) and `packages/*` (UI kit, translations, API client, shared logic)

## Run

```powershell
npm install
copy apps\mobile\.env.example apps\mobile\.env   # EXPO_PUBLIC_API_URL=http://<API host>:5080/m
npm run web          # browser preview on http://localhost:8088 (the API must allow that origin in Cors:AllowedOrigins)
npm run typecheck; npm run lint; npm test
```

On a phone, the server address can also be changed on the sign-in screen ("Server: … · Change").

## Build the APK (EAS)

```powershell
cd apps\mobile
npx.cmd eas-cli@latest build -p android --profile production-apk
```

- `eas.json` → profile `production-apk`: release APK, no developer tools, `EXPO_PUBLIC_API_URL` set to the live API, HTTPS only.
- Signing: `credentialsSource: local` reads `apps/mobile/credentials.json` (gitignored), which points at the release keystore kept outside the repository. Never commit either.
- Raise `version` and `android.versionCode` in `app.json` for every new release, or Android won't install it over the old one.

The ride features only work against an API that has the `android-app` branch deployed (the `/m/api` endpoints and the `AddRideHailing` migration).
