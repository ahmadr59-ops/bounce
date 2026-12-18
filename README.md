# BOUNCE! (باونس!) — Release Candidate (`v0.1.0`)

**Live Online PWA:** https://ahmadr59-ops.github.io/bounce/

Fast-paced 3-way club bouncer sorting game built with zero runtime dependencies (`TypeScript 5` strict, `Vite 6`, custom `Canvas 2D` cartoon/ragdoll renderer, `Web Audio API` 120-BPM beat & synth SFX, full Persian `RTL` & English `LTR` i18n, and Offline PWA support).

---

## 1-Click Play on Windows

Double-click **`Play-BOUNCE.bat`** in this folder to start the local preview server on `http://localhost:4180/` and open your browser automatically.

---

## Development & Verification Commands

Run all commands using `npm.cmd` on Windows PowerShell (`Node.js` in `PATH`):

```powershell
# Start Vite dev server with hot reload
npm.cmd run dev

# Static checks & unit/simulation/integration tests
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test

# Production bundle output in dist/
npm.cmd run build

# Local preview of built dist/
npm.cmd run preview

# End-to-End & Adversarial QA (Playwright Chromium)
npm.cmd run test:e2e
```

---

## Installing BOUNCE! as a 1-Click Offline App (PWA)

Deploy the generated `dist/` folder to any static HTTPS host (Cloudflare Pages, Netlify Drop, Vercel, Firebase Hosting, or GitHub Pages):
- **iPhone / iPad (Safari):** Open the HTTPS link -> **Share** -> **Add to Home Screen** (`apple-touch-icon.png` included).
- **Android (Chrome):** Open the HTTPS link -> Menu -> **Install app / Add to Home screen**.
- **Desktop (Chrome / Edge):** Click the **Install BOUNCE!** icon in the browser address bar.

Once installed, `public/sw.js` caches the app shell (`./`) for offline play.

---

## Directory Structure

```text
bounce/
├── Play-BOUNCE.bat                 # 1-click Windows local server launcher (port 4180)
├── index.html                      # PWA & mobile viewport shell
├── public/
│   ├── manifest.webmanifest        # PWA manifest (relative ./ paths)
│   ├── sw.js                       # Offline cache-first Service Worker
│   └── icons/                      # SVG + PNG (180/192/512) club icons
├── scripts/
│   └── generate-icons.py           # Reproducible stdlib PNG icon generator
├── src/
│   ├── config/                     # Data-driven balance, traits, clubs, cosmetics, achievements
│   ├── core/                       # Zero-DOM pure simulation, FSM, rules, PRNG, save & progression
│   ├── engine/                     # Canvas 2D renderer, ragdolls, particles, audio, haptics, swipe input
│   ├── services/                   # Swappable adapters (Storage, Time, Analytics, Crash, Monetization, Share)
│   ├── i18n/                       # Full English (LTR) & Persian (RTL) dictionaries + digit formatter
│   ├── ui/                         # ErrorBoundary banner & Settings/Accessibility modal
│   ├── app.ts                      # Top-level BounceApp coordinator
│   └── main.ts                     # Boot & Service Worker registration
├── tests/
│   ├── unit/                       # PRNG, Swipe, FSM, Rules, Controller, Save/Codec, i18n/Adapters
│   ├── simulation/                 # 10 handcrafted + 72 career + 1,000 procedural + 365 daily seeds
│   ├── integration/                # ShiftController + SaveManager + CareerEngine integration
│   └── e2e/                        # Playwright Chromium responsive, gameplay, tamper, soak & XSS tests
└── docs/                           # GDD, Architecture, Risk Register, QA/DoD, Runbook, Authoring & Checklist
```
