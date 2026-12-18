# BOUNCE! Operations, Build & Deployment Runbook

## 1. Prerequisites
- **Node.js:** Tested on Node `v26.15.1` (`npm.cmd` / `npx.cmd` on Windows PowerShell).
- **Zero Runtime Dependencies:** `package.json` contains **zero** `dependencies` — only `devDependencies` (`vite`, `typescript`, `vitest`, `@playwright/test`, `eslint`).
- **Offline Build Safety:** Because all rendering, SFX, and UI logic are self-contained, `npm.cmd run build` requires zero internet access after `node_modules` installation.

## 2. Production Build & Static Hosting (`dist/`)
`vite.config.ts` sets `base: './'` and `public/manifest.webmanifest` / `public/sw.js` use relative `./` URLs so `dist/` deploys cleanly at both root domains (`https://bounce.example.com/`) and subpath mirrors (`https://user.github.io/bounce/`).

Recommended zero-config static hosts:
- **Cloudflare Pages / Netlify Drop / Vercel:** Upload or point directly to `dist/` with build command `npm run build` and output directory `dist`.
- **Firebase Hosting:** Set `"public": "dist"` in `firebase.json` and deploy.
- **GitHub Pages:** Upload `dist/` (`public/.nojekyll` is already copied into `dist/`).

Important HTTPS headers recommended on host:
- Serve `sw.js` with `Cache-Control: no-cache` so Service Worker updates propagate quickly.
- Enforce `Content-Security-Policy` (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:;`).

## 3. Native Mobile Store Wrapping (Capacitor)
1. Install Capacitor CLI (`@capacitor/core`, `@capacitor/cli`, `@capacitor/ios`, `@capacitor/android`).
2. Point `webDir` to `dist`.
3. Copy (`npx cap copy`) and map optional native haptics (`navigator.vibrate` already works on Android/Chrome; iOS WKWebView can hook Capacitor Haptics inside `src/engine/haptics.ts`).

## 4. Wiring Production Service Adapters (`src/services/`)
All external integrations are strictly isolated behind clean TypeScript interfaces in `src/services/interfaces.ts`:

| Adapter Interface | Current Local Impl | Production Swap Notes |
| --- | --- | --- |
| `IStorageAdapter` | `SaveManager` (`bounce_save_v1` + backup + `v0->v1` migration) | Ready as local cache; sync `SaveDataV1.syncMeta` (`revision`) to backend REST/Firestore when accounts are enabled. |
| `ITimeService` | `LocalTimeService` (monotonic clock tamper guard `maxObservedUtcMs`) | Optionally override `nowUtcMs()` with server `Date` header response for competitive Daily Guestlist leaderboards. |
| `IAnalyticsAdapter` | `LocalAnalyticsAdapter` (strict `analyticsConsent` gate, no query-string PII) | Pass `transport` callback pointing to PostHog / Plausible / GA4 / Firebase Analytics. |
| `ICrashReporter` | `LocalCrashReporter` (redacts `target=...`, buffers 50 entries) | Pass `transport` callback forwarding `CrashEntry` to Sentry / Bugsnag. |
| `IMonetizationAdapter` | `LocalMonetizationAdapter` (`sdkConnected = false`) | Set `sdkConnected = true` only after store IAP / AdMob SDK approval. Enforces `mode === 'CAREER'` (ranked `DAILY` & `OVERTIME` remain strictly ad-free). |
