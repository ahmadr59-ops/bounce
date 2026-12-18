# سند معماری نرم‌افزار، مدل داده و نسخه‌بندی Save — باونس! (BOUNCE!)

**نسخه سند:** `1.0.0-phase0`  
**مسیر پروژه:** `C:\Users\Predator\.gemini\antigravity\scratch\bounce`  

---

## ۱. انتخاب استک فنی و استدلال مهندسی

| معیار | **TypeScript + Vite + Custom Canvas 2D (پیشنهادی)** | TypeScript + Phaser 3 | Unity / Godot WebGL |
| :--- | :--- | :--- | :--- |
| **حجم باندل فشرده (Gzipped)** | **~۴۵ تا ۷۰ کیلوبایت** (لود فوری زیر ۱ ثانیه روی موبایل) | ~۵۰۰ تا ۹۰۰ کیلوبایت | ۲ تا ۱۵ مگابایت |
| **ایزوله‌سازی شبیه‌ساز قوانین** | **۱۰۰٪ خالص در `src/core`** (قابل تست و شبیه‌سازی ۱۰۰۰ شیفت در Node زیر ۲ ثانیه) | وابسته به چرخه صحنه و Input Manager موتور | سنگین برای تست واحد سریع وب |
| **رندر متون فارسی RTL و آیکون** | **بومی در HTML/CSS** (چیدمان منطقی RTL/LTR بدون باگ Bidi) | نیازمند ابزار متن RTL جدا در WebGL | حجم زیاد فونت و پیچیدگی RTL |
| **فیزیک کارتونی و مصرف باتری** | **فیزیک سبک Spring + Ragdoll سفارشی روی Canvas 2D با Object Pool** (کمترین مصرف باتری) | موتور فیزیک کامل اما سنگین‌تر از نیاز یک بازی سوایپ | مصرف بالای GPU و باتری در مرورگر موبایل |
| **مسیر عرضه موبایل (iOS/Android)** | آماده بسته‌بندی مستقیم با **Capacitor** بدون تغییر کد هسته | Capacitor | خروجی Native |

**استک تاییدشده:** `TypeScript 5` (`strict: true`, `noUncheckedIndexedAccess: true`) + `Vite 6` (`base: './'`) + رندرر اختصاصی `HTML5 Canvas 2D` + سینت‌سایزر بیت و افکت صوتی `Web Audio API` + رابط کاربری تایپ‌شده DOM با CSS Logical Properties + `Vitest` + `Playwright` + `PWA`.

*(ابزارهای محیط توسعه محلی روی سیستم شما تأیید شده و آماده هستند: `Node.js v26.15.1`, `npm v11.21.3`, `git 2.55.0`, `Playwright Chromium v1260`.)*

---

## ۲. معماری لایه‌ای و ساختار پوشه‌ها

معماری شش‌ضلعی با جهت وابستگی تک‌طرفه: `ui / engine / services` ──▶ `core` ──▶ `config`.  
با قانون `no-restricted-globals` در ESLint، هرگونه دسترسی `src/core/**` به `window`، `document`، `localStorage`، `Canvas` و `AudioContext` در سطح بیلد مسدود می‌شود.

```text
bounce/
├── docs/
│   ├── GDD.md                      # سند طراحی اجرایی باونس
│   ├── ARCHITECTURE.md             # معماری، ماشین حالت، مدل داده و Save
│   ├── RISK_REGISTER.md            # ۱۴ ریسک اختصاصی و راه‌حل پیشگیرانه
│   └── QA_AND_DOD.md               # معیارهای پذیرش فازها، استراتژی تست و حقوقی
├── public/
│   ├── manifest.webmanifest        # پیکربندی PWA
│   ├── sw.js                       # Service Worker آفلاین
│   └── icons/                      # آیکون‌های SVG و PNG موبایل/iOS
├── src/
│   ├── config/
│   │   ├── balance.config.ts       # زمان حباب قانون، آستانه سوایپ ۲۸px، صبر، ضرایب
│   │   ├── traits.data.ts          # تعریف صفت‌ها، آیکون‌ها و رنگ‌های متمایز کوررنگی
│   │   ├── clubs.data.ts           # متادیتای ۶ منطقه شبانه + ۱۰ شیفت دست‌ساز اول
│   │   ├── achievements.data.ts    # ۲۰ دستاورد
│   │   └── cosmetics.data.ts       # طناب‌های مخملی، مهرها، ردها و تم‌ها
│   ├── core/                       # هسته خالص شبیه‌سازی و حافظه (Browser-Free)
│   │   ├── types.ts
│   │   ├── prng/                   # Mulberry32 + FNV-1a Hash
│   │   ├── fsm/                    # ShiftFSM (با پرده مخفی Blind Pause)
│   │   ├── rules/                  # ارزیاب قانون اولویت قطعی و پیش‌بینی VIP/Replace
│   │   ├── generator/              # ژنراتور شیفت، مهمان‌های ماژولار و اعتبارسنج عدالت
│   │   ├── simulation/             # ShiftController (گام ثابت 1/120s بدون رانش زمان)
│   │   ├── progression/            # رتبه‌ها، دستاوردها، اهداف شیفت، اقتصاد Tips
│   │   ├── share/                  # کدک چالش بدون سرور و تولید متن تیتر روزنامه زرد
│   │   └── save/                   # SaveSchema + Per-field Healing + Migration v0->v1
│   ├── engine/
│   │   ├── loop.ts                 # FixedTimestepLoop + Background RAF Stop
│   │   ├── ragdoll.ts              # استخر اشیاء FlyingGuestPool (پرتاب و چرخش کارتونی)
│   │   ├── particles.ts            # استخر ذرات کاغذ رنگی VIP، جرقه و قلب
│   │   ├── renderer.ts             # رندرر کاراکترهای ماژولار، پنجره کلاب و حباب آیکونیک
│   │   ├── swipe-input.ts          # تشخیص سوایپ ۳ جهته (Deadzone + زاویه + چندلمسی)
│   │   ├── audio.ts                # بیت ریتمیک کلاب هماهنگ با کمبو + افکت پرتاب/خش صفحه
│   │   └── haptics.ts              # ویبره لمسی قابل قطع
│   ├── services/
│   │   ├── interfaces.ts
│   │   ├── storage.adapter.ts      # نوشتن اتمیک دو بافری bounce_save_v1
│   │   ├── time.adapter.ts         # زمان UTC، Streak Shield و محافظ دستکاری ساعت
│   │   ├── analytics.adapter.ts    # گیت رضایت حریم خصوصی + بافر رویدادها
│   │   ├── crash.adapter.ts        # بافر خطاها با سانسور توکن‌ها
│   │   ├── monetization.adapter.ts # پوسته خرید/جایزه غیرفعال در Daily/Overtime
│   │   └── share.adapter.ts        # تولید کارت PNG روزنامه زرد + Web Share API
│   ├── i18n/
│   │   ├── i18n.ts                 # RTL/LTR و ارقام فارسی
│   │   ├── fa.json
│   │   └── en.json
│   ├── ui/
│   │   ├── settings-modal.ts       # تنظیمات کامل + ریست دو مرحله‌ای
│   │   └── error-boundary.ts       # بنر آفلاین / خطا / محدودیت حافظه
│   ├── app.ts                      # Composition Root و کنترلر چرخه حیات
│   ├── main.ts
│   └── styles.css                  # CSS Logical Properties + Safe Area
└── tests/
    ├── unit/                       # تست قوانین، اولویت، FSM، سوایپ، PRNG، Save، i18n
    ├── simulation/                 # اعتبارسنجی ۱۰۰۰ بذر شیفت + ۳۶۵ شیفت Daily
    ├── integration/                # تعامل ShiftController + SaveManager + Progression
    └── e2e/                        # تست‌های Playwright و تست خصمانه
```

---

## ۳. ماشین حالت شیفت (`ShiftFSM`)

برای جلوگیری از تقلب در حالت چالش روزانه، وقتی وارد `PAUSED` می‌شویم پرچم **پرده مکث کور (Blind Pause)** صف و حباب قانون را مخفی می‌کند تا بازیکن با نگه داشتن Pause نتواند یادداشت‌برداری کند.

```text
[MENU] ──(Start Shift)──▶ [READY] ──▶ [RULE_ANNOUNCE (2.2s, Patience Frozen)]
  ▲                                            │
  │                                  (Timer Done / Tap Skip)
  │                                            ▼
  │         [PAUSED (Blind)] ◀──(Pause)── [QUEUE_ACTIVE] ◀──(Next Rule)──┐
  │               │                            │                         │
  │               └──(Resume)──────────────────┤                         │
  │                                            ├──(Mistake)──▶ [FLASHBACK_FEEDBACK (0.9s)]
  │                                            │                    │
  │                                            │          (Hearts > 0) ──▶ [QUEUE_ACTIVE]
  │                                            │          (Hearts = 0) ──▶ [SHIFT_FIRED]
  │                                            │
  │                                  (Wave/Shift Complete)
  │                                            ▼
  │                            (Overtime?) ──▶ [WAVE_CHOICE] ──(Deeper)──▶ [RULE_ANNOUNCE]
  │                                  │               │
  │                            (Career/Daily)    (Clock Out)
  │                                  ▼               ▼
  └──────────(Menu / Retry)─── [SHIFT_CLEAR] ◀───────┘
```

---

## ۴. مدل داده‌های اصلی (Core TypeScript Schemas)

```typescript
export type BodyShape = 'ROUND' | 'BULKY' | 'TALL' | 'CAT';
export type HeadwearTrait = 'NONE' | 'CROWN' | 'TOP_HAT' | 'BEANIE' | 'HORNS';
export type EyewearTrait = 'NONE' | 'SHADES' | 'MONOCLE' | 'STAR_GLASSES' | 'VR_VISOR';
export type PropTrait = 'NONE' | 'COFFEE' | 'BOOMBOX' | 'BALLOON' | 'SKATEBOARD' | 'VIP_PASS';

export type TraitId =
  | `head:${Exclude<HeadwearTrait, 'NONE'>}`
  | `eye:${Exclude<EyewearTrait, 'NONE'>}`
  | `prop:${Exclude<PropTrait, 'NONE'>}`
  | `body:${BodyShape}`;

export type SwipeDirection = 'LEFT' | 'RIGHT' | 'UP';

export interface GuestTraits {
  readonly body: BodyShape;
  readonly headwear: HeadwearTrait;
  readonly eyewear: EyewearTrait;
  readonly prop: PropTrait;
  readonly accentHue: number; // فقط تزئینی؛ هرگز ملاک تشخیص قانون نیست
}

export interface GuestEntity {
  readonly id: string;
  readonly indexInShift: number;
  readonly traits: GuestTraits;
  readonly patienceDurationMs: number;
}

export type RuleEventType =
  | 'BAN_TRAIT'
  | 'REPLACE_RULE'
  | 'VIP_NTH_GUEST'
  | 'VIP_CUE_TRAIT'
  | 'SAFE_PASS_EXCEPTION';

export interface RuleInstruction {
  readonly id: string;
  readonly atGuestIndex: number;
  readonly type: RuleEventType;
  readonly targetTrait?: TraitId;
  readonly replaceOldTrait?: TraitId;
  readonly countAhead?: number; // برای VIP_NTH_GUEST
  readonly exceptionTrait?: TraitId;
}

export interface ActiveRuleState {
  readonly bannedTraits: readonly TraitId[];
  readonly safePassTrait: TraitId | null;
  readonly vipCueTrait: TraitId | null;
  readonly vipCountdown: number | null; // شمارش معکوس تا مهمان VIP هدف
}

export interface ShiftDefinition {
  readonly id: string;
  readonly schemaVersion: 1;
  readonly clubIndex: number;
  readonly shiftInClub: number;
  readonly seed: number;
  readonly guests: readonly GuestEntity[];
  readonly ruleTimeline: readonly RuleInstruction[];
  readonly isBoss?: boolean;
}

export interface DecisionOutcome {
  readonly guestId: string;
  readonly action: SwipeDirection | 'TIMEOUT';
  readonly expectedAction: SwipeDirection;
  readonly correct: boolean;
  readonly reactionMs: number;
  readonly violatedRule?: RuleEventType;
  readonly culpritTrait?: TraitId;
}
```

---

## ۵. طرح ذخیره‌سازی مقاوم، نسخه‌بندی Save و آمادگی ابری

* **کلیدهای ذخیره‌سازی اتمیک:** `bounce_save_tmp` → تأیید چک‌سام `fnv1aHex` → کپی نسخه قبلی به `bounce_save_backup` → ارتقا به `bounce_save_v1`.
* **ترمیم تک‌فیلدی (Per-Field Healing):** در صورت دستکاری یک عدد (مثلاً منفی شدن انعام‌ها یا تغییر نامعتبر آرایه تاریخ‌ها)، فقط همان فیلد به مقدار ایمن برمی‌گردد و کل سابقه بازیکن حفظ می‌شود.
* **زنجیره مهاجرت `migrateSave`:** پشتیبانی از `v0 -> v1` و ساختار آماده `syncMeta: { revision, lastSyncedRevision, lastSyncedAtUtc }`.
* **حالت خصوصی مرورگر (`QuotaExceededError`):** سوییچ خودکار روی `InMemoryStorageBackend` همراه با بنر اطلاع‌رسانی غیرمزاحم بدون کرش.
