export const BALANCE = {
  playfield: {
    logicalWidth: 400,
    logicalHeight: 700,
    cardAnchorX: 200,
    cardAnchorY: 455,
  },
  simulation: {
    fixedDtSec: 1 / 120,
    maxFrameDtSec: 0.05,
  },
  swipe: {
    deadzonePx: 28,
    commitDistancePx: 64,
    maxPreviewPx: 120,
    upMinDeg: -135,
    upMaxDeg: -45,
  },
  timers: {
    ruleAnnounceMs: 2200,
    ruleMinSkipMs: 450,
    flashbackMs: 900,
    basePatienceMs: 4800,
    minPatienceMs: 2400,
    instantRetryMs: 120,
  },
  scoring: {
    startingHearts: 3,
    baseSortTips: 100,
    vipBonusTips: 250,
    maxSpeedBonusTips: 80,
    feverThresholds: [0, 4, 9, 15] as const,
    maxFeverMultiplier: 4,
    overtimeWaveSize: 15,
  },
  renderer: {
    maxDpr: 2,
    maxParticles: 180,
    maxPopups: 20,
    maxFlyingGuests: 6,
  },
} as const;
