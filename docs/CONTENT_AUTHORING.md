# BOUNCE! Content Authoring & Live-Ops Guide

Designers can tune pacing, add new shifts/clubs, add cosmetics/achievements, and add languages **without editing any simulation code inside `src/core/`**.

---

## 1. Tuning Game Balance (`src/config/balance.config.ts`)
Edit `BALANCE` constants:
- `swipe`: `deadzonePx` (`28`), `commitDistancePx` (`64`), `maxPreviewPx` (`120`), `upMinDeg` (`-135`), `upMaxDeg` (`-45`).
- `timers`: `ruleAnnounceMs` (`2200`), `ruleMinSkipMs` (`450`), `flashbackMs` (`900`), `basePatienceMs` (`4800`), `minPatienceMs` (`2400`), `instantRetryMs` (`120`).
- `scoring`: `startingHearts` (`3`), `baseSortTips` (`100`), `vipBonusTips` (`250`), `maxSpeedBonusTips` (`80`), `feverThresholds` (`[0, 4, 9, 15]`), `maxFeverMultiplier` (`4`), `overtimeWaveSize` (`15`).

Re-run `npm.cmd test` after any timer change so `validateShiftFairness` confirms no shift violates patience minimums.

---

## 2. Adding or Editing Handcrafted Shifts (`src/config/clubs.data.ts`)
1. Append a new `makeShift(id, shiftInClub, guests, ruleTimeline, isBoss)` entry to `CLUB_1_HANDCRAFTED` (or create `CLUB_2_HANDCRAFTED` and register it in `src/core/generator/shift-generator.ts`).
2. Each `GuestEntity` uses traits from `src/config/traits.data.ts`:
   - `body`: `'ROUND' | 'BULKY' | 'TALL' | 'CAT'`
   - `headwear`: `'NONE' | 'CROWN' | 'TOP_HAT' | 'BEANIE' | 'HORNS'`
   - `eyewear`: `'NONE' | 'SHADES' | 'MONOCLE' | 'STAR_GLASSES' | 'VR_VISOR'`
   - `prop`: `'NONE' | 'COFFEE' | 'BOOMBOX' | 'BALLOON' | 'SKATEBOARD' | 'VIP_PASS'`
3. Each `RuleInstruction` targets a 0-based `atGuestIndex` and uses one of `BAN_TRAIT`, `REPLACE_RULE`, `VIP_NTH_GUEST`, `VIP_CUE_TRAIT`, or `SAFE_PASS_EXCEPTION`.
4. **Always run `npm.cmd test`**: `tests/simulation/fairness-balance.test.ts` automatically runs `validateShiftFairness` and an oracle clear check on every handcrafted and procedural shift to prove zero contradictions.

---

## 3. Adding Cosmetics & Achievements
- **Cosmetics (`src/config/cosmetics.data.ts`):** Add a `CosmeticItem` under `'ROPE' | 'STAMP' | 'TRAIL' | 'THEME'` with `id`, `priceTips`, `primaryColor`, and `secondaryColor`, then add `cosmetic.<id>` translation keys to both `src/i18n/en.json` and `src/i18n/fa.json`.
- **Achievements (`src/config/achievements.data.ts` + `src/core/progression/career-engine.ts`):** Add the achievement ID and `rewardTips` in `ACHIEVEMENTS`, add its unlock condition in `evaluateAchievements`, and add `ach.<id>.title` / `ach.<id>.desc` keys in `en.json` and `fa.json`.

---

## 4. Adding a New Language (`src/i18n/`)
1. Duplicate `src/i18n/en.json` as `src/i18n/<lang>.json` (keeping every key identical, including `{n}`, `{tips}`, `{date}` interpolation tokens).
2. Register the new locale in `src/i18n/i18n.ts` (`LocaleCode` + `DICTS`) and add a selector button in `src/ui/settings-modal.ts`.
3. `tests/unit/i18n-and-adapters.test.ts` automatically verifies 100% key parity across dictionaries. Keep `<canvas>` at `direction: ltr` inside CSS (`src/styles.css`) even for RTL locales.
