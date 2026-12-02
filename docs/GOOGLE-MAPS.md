# Google Maps in the AJK Transport app

The Android app shows Google's map and draws the route along the real road. Two keys are needed:
- an **app key**, built into the APK, for the map;
- a **server key**, kept on the API server, for the road-shaped route line.

Distances, times and fares still come from our own AJK road network, so a Google outage never changes a price.

| Key | Google API | Where it goes | Without it |
|---|---|---|---|
| App key | Maps SDK for Android | `GOOGLE_MAPS_ANDROID_KEY` at build time | The app uses the OpenStreetMap map (MapLibre) |
| Server key | Routes API | `GoogleMaps__ServerKey` on the API server | The route is drawn along our road network, not the exact road |

`GET /m/api/health` shows `features.roadRoutes: true` once the server key is set.

## 1. Google Cloud project

1. Open https://console.cloud.google.com, create a project, e.g. "AJK Transport".
2. **Billing:** link a billing account. Google requires one even for the free usage.
3. **APIs & Services → Library:** enable **Maps SDK for Android** and **Routes API**.
4. **Costs:** check the current prices on Google's pricing page; map views in Android apps are listed separately from Routes requests. Set limits:
   - a budget alert (Billing → Budgets & alerts);
   - a daily cap on the Routes API (APIs & Services → Routes API → Quotas).

   The API caches each route for 6 hours, so repeated quotes for the same trip don't cost extra.

## 2. App key (map)

**Credentials → Create credentials → API key**, then **Edit**:

- **Application restrictions: Android apps → Add**
  - package name: `pk.ajktransport.app`
  - SHA-1 of the release signing key: `28:A8:86:02:3B:BB:24:C9:60:58:7E:D3:42:E2:0F:C8:7E:A5:2E:F9`
  - (to test a debug build too, also add the debug key's SHA-1)
- **API restrictions: Restrict key → Maps SDK for Android** only.

Give the key to the build, and never commit it:

- **EAS cloud build:** run this in `AjkTransportSystem-Mobile/apps/mobile`:

  ```powershell
  npx.cmd eas-cli@latest env:create --name GOOGLE_MAPS_ANDROID_KEY --value <app key> --environment production --visibility sensitive
  ```

  The `production-apk` profile reads the `production` environment.
- **Local build:** add `GOOGLE_MAPS_ANDROID_KEY=<app key>` to `apps/mobile/.env`. That file is in `.gitignore`.

Rebuild the APK; the new map appears only in a new build.

## 3. Server key (road-shaped routes)

Create a second API key:

- **API restrictions: Routes API** only.
- **Application restrictions:** IP addresses, with the API server's outgoing IP. If the host doesn't publish one, use none, and rely on the API restriction and the quota.

Set it on the API server as the environment variable `GoogleMaps__ServerKey`. Locally:

```powershell
cd AjkTransportSystem.API
dotnet user-secrets set "GoogleMaps:ServerKey" "<server key>"
```

## How it works

- **App:** `packages/app-core/src/map/LiveMap.native.tsx` picks `GoogleLiveMap` when the build had the app key (`extra.googleMaps` from `app.config.ts`), otherwise the MapLibre map. Both draw the same pins, the route line and the moving driver car.
- **API:** `AjkTransportSystem.API/Mobile/Services/GoogleRoutes.cs` asks Google's Routes API for the road line when a quote is made and returns it as `shape`. If Google fails or has no key, `shape` is null and the app draws the road-network path.
