# BOUNCE! Release Candidate Verification & Pre-Launch Checklist (`v0.1.0`)

## 1. Automated Verification Summary (Final Verified Run)

| Gate | Command | Observed Result |
| --- | --- | --- |
| TypeScript Strict Check | `npm.cmd run typecheck` (`tsc --noEmit`) | **PASS** — `0` errors (`strict: true`, `noUncheckedIndexedAccess: true`) |
| Static Linter & Core Purity | `npm.cmd run lint` (`eslint src tests`) | **PASS** — `0` errors, `0` warnings (`no-restricted-globals` enforced on `src/core/**`) |
| Unit, Simulation & Integration Suite | `npm.cmd test` (`vitest run`) | **PASS** — `9/9` test files, `30/30` tests passed (`754ms`), covering `10/10` handcrafted Club 1 shifts, `72/72` Career shifts, `1,000/1,000` procedural seeds, and `365/365` UTC daily seeds |
| Production Bundle Build | `npm.cmd run build` (`tsc --noEmit && vite build`) | **PASS** — built `dist/index.html` (`0.96 kB` \| gzip `0.46 kB`), `dist/assets/index-CfcxVYjG.css` (`7.91 kB` \| gzip `2.28 kB`), `dist/assets/index-DTB6eIz1.js` (`144.19 kB` \| gzip `39.77 kB`) in `215ms` |
| End-to-End & Adversarial QA | `npm.cmd run test:e2e` (`playwright test`, Chromium headless) | **PASS** — `8/8` tests passed (`16.7s`): 4 responsive viewports, FA RTL / EN LTR + LTR canvas isolation, real swipe gameplay & persistence, drag-back cancellation + multitouch spam, mid-shift rotation Blind Pause, save corruption recovery & tamper healing + 2-step reset, offline banner + clock skew, XSS URL rejection, and 50-retry CDP heap soak (`< 15 MB` growth, `0` console/page errors) |
| Static Security Audit | `Select-String ... innerHTML\|eval\(` | **PASS** — `0` `eval(`/`Function(` occurrences; all `innerHTML` calls strictly render static markup and trusted dictionary strings |
| Dependency Security Audit | `npm.cmd audit --omit=dev` | **PASS** — `0` production vulnerabilities (zero runtime dependencies). Dev-only audit reported `3` advisories (`@vitest/mocker` + `tinypool`, build/test-time only, zero production bundle impact) |

---

## 2. Human Pre-Launch Sign-Off Checklist

### A. Real Hardware & Cross-Browser Manual QA
- [ ] Play full Club 1 (Shifts 1–12) one-handed on a physical iOS Safari device (notch/Dynamic Island Safe Area, Web Audio unlock on first tap, `Add to Home Screen` standalone PWA mode).
- [ ] Play on a physical Android Chrome device (`navigator.vibrate` haptics, back gesture handling, offline airplane-mode launch via Service Worker).
- [ ] Verify Persian Nastaliq/Vazir/system Arabic fallback legibility on both iOS and Android screens.

### B. Legal, Privacy & Store Compliance
- [ ] Host official **Privacy Policy** and **Terms of Service** URLs and link them inside `settings.legalBody` (`src/i18n/en.json` & `src/i18n/fa.json`) if connecting external analytics or ads.
- [ ] Verify GDPR/CCPA consent flow matches your chosen analytics vendor (`analyticsConsent` defaults to `false` until explicitly toggled on by the player).
- [ ] Confirm age rating questionnaire (cartoon club theme, zero real-money gambling mechanics).

### C. Production Hosting & Monitoring
- [ ] Upload `dist/` to Cloudflare Pages / Netlify / Vercel / Firebase Hosting with HTTPS enabled and `sw.js` `no-cache` header configured.
- [ ] Connect production transport callbacks to `LocalAnalyticsAdapter` and `LocalCrashReporter` in `src/app.ts` (optional).
- [ ] Set up uptime & error alerts tracking `session_start`, `shift_start`, `shift_clear`, `shift_fired`, and `daily_complete` funnels.

### D. Post-Launch Roadmap (Months 1–3)
- **Month 1:** Monitor D1/D7 retention and per-shift fail rates across Shifts 1–24; tune `BALANCE.timers` if any club causes an unfair drop-off spike.
- **Month 2:** Add Club 7 handcrafted weekend showcase + seasonal limited cosmetics (`src/config/cosmetics.data.ts`).
- **Month 3:** Enable optional cloud save sync using existing `SaveDataV1.syncMeta.revision` and competitive Daily Guestlist verified server timestamps.
