import { findCosmeticById } from '../../config/cosmetics.data';
import { fnv1aHex } from '../prng/hash';
import type { SaveDataV1, SaveEnvelope, ShiftRecord } from '../types';

export const CURRENT_SAVE_SCHEMA_VERSION = 1 as const;

export function createDefaultSave(nowUtcMs = Date.now()): SaveDataV1 {
  const anonId = `bn-${fnv1aHex(`anon:${nowUtcMs}:${Math.random()}`)}`;
  return {
    playerId: anonId,
    settings: {
      language: 'en',
      sfxEnabled: true,
      musicEnabled: true,
      hapticsEnabled: true,
      reducedMotion: false,
      highContrastColorblind: false,
      analyticsConsent: false,
    },
    progression: {
      highestUnlockedShiftIndex: 0,
      totalTips: 0,
      tipsBalance: 0,
      xp: 0,
      shiftRecords: {},
      overtimeBestWaves: 0,
      overtimeBestTips: 0,
    },
    daily: {
      lastPlayedUtcDate: null,
      completedUtcDates: [],
      currentStreak: 0,
      bestStreak: 0,
      streakShields: 0,
      maxObservedUtcMs: nowUtcMs,
    },
    cosmetics: {
      unlockedIds: [
        'rope_velvet',
        'stamp_classic',
        'trail_spark',
        'theme_neon_alley',
        'theme_high_contrast',
      ],
      equippedRopeId: 'rope_velvet',
      equippedStampId: 'stamp_classic',
      equippedTrailId: 'trail_spark',
      equippedThemeId: 'theme_neon_alley',
    },
    achievements: {},
    stats: {
      totalShifts: 0,
      totalShiftsCleared: 0,
      totalGuestsSorted: 0,
      totalVipSorted: 0,
      totalBounced: 0,
      bestFeverCombo: 0,
      dailyCompletions: 0,
    },
    syncMeta: {
      revision: 1,
      lastSyncedRevision: 0,
      lastSyncedAtUtc: null,
    },
  };
}

export function computePayloadChecksum(payload: SaveDataV1): string {
  return fnv1aHex(JSON.stringify(payload));
}

export function wrapSaveEnvelope(payload: SaveDataV1, nowUtcMs = Date.now()): SaveEnvelope {
  return {
    schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    checksum: computePayloadChecksum(payload),
    savedAtUtc: nowUtcMs,
    payload,
  };
}

function asNonNegInt(val: unknown, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0
    ? Math.floor(val)
    : fallback;
}

function asBool(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

function asRecord(val: unknown): Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

export function sanitizeAndHealSave(
  raw: unknown,
  nowUtcMs = Date.now(),
): { data: SaveDataV1; healedFields: string[] } {
  const def = createDefaultSave(nowUtcMs);
  const root = asRecord(raw);
  const healed: string[] = [];

  const settingsRaw = asRecord(root.settings);
  const progRaw = asRecord(root.progression);
  const dailyRaw = asRecord(root.daily);
  const cosmRaw = asRecord(root.cosmetics);
  const achRaw = asRecord(root.achievements);
  const statsRaw = asRecord(root.stats);
  const syncRaw = asRecord(root.syncMeta);

  const playerId =
    typeof root.playerId === 'string' && root.playerId.length >= 3 && root.playerId.length <= 64
      ? root.playerId
      : (healed.push('playerId'), def.playerId);

  const language =
    settingsRaw.language === 'fa' || settingsRaw.language === 'en'
      ? settingsRaw.language
      : def.settings.language;

  const shiftRecords: Record<string, ShiftRecord> = {};
  const rawRecords = asRecord(progRaw.shiftRecords);
  for (const [k, v] of Object.entries(rawRecords)) {
    const rec = asRecord(v);
    const starsRaw = rec.stars;
    const stars: 0 | 1 | 2 | 3 =
      starsRaw === 0 || starsRaw === 1 || starsRaw === 2 || starsRaw === 3
        ? starsRaw
        : (healed.push(`shiftRecords.${k}.stars`), 0);
    shiftRecords[k] = {
      bestTips: asNonNegInt(rec.bestTips, 0),
      stars,
      perfect: asBool(rec.perfect, false),
      attempts: asNonNegInt(rec.attempts, 1),
    };
  }

  const unlockedSet = new Set<string>(def.cosmetics.unlockedIds);
  if (Array.isArray(cosmRaw.unlockedIds)) {
    for (const id of cosmRaw.unlockedIds) {
      if (typeof id === 'string' && findCosmeticById(id)) {
        unlockedSet.add(id);
      }
    }
  }

  const pickEquipped = (rawId: unknown, fallback: string): string =>
    typeof rawId === 'string' && unlockedSet.has(rawId) ? rawId : fallback;

  const achievements: Record<string, number> = {};
  for (const [k, v] of Object.entries(achRaw)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      achievements[k] = v;
    }
  }

  const completedUtcDates = Array.isArray(dailyRaw.completedUtcDates)
    ? dailyRaw.completedUtcDates
        .filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
        .slice(-60)
    : [];

  const highestUnlocked = asNonNegInt(progRaw.highestUnlockedShiftIndex, 0);
  if (
    progRaw.highestUnlockedShiftIndex !== undefined &&
    progRaw.highestUnlockedShiftIndex !== highestUnlocked
  ) {
    healed.push('progression.highestUnlockedShiftIndex');
  }

  const tipsBalance = asNonNegInt(progRaw.tipsBalance, 0);
  if (progRaw.tipsBalance !== undefined && progRaw.tipsBalance !== tipsBalance) {
    healed.push('progression.tipsBalance');
  }

  const data: SaveDataV1 = {
    playerId,
    settings: {
      language,
      sfxEnabled: asBool(settingsRaw.sfxEnabled, def.settings.sfxEnabled),
      musicEnabled: asBool(settingsRaw.musicEnabled, def.settings.musicEnabled),
      hapticsEnabled: asBool(settingsRaw.hapticsEnabled, def.settings.hapticsEnabled),
      reducedMotion: asBool(settingsRaw.reducedMotion, def.settings.reducedMotion),
      highContrastColorblind: asBool(
        settingsRaw.highContrastColorblind,
        def.settings.highContrastColorblind,
      ),
      analyticsConsent: asBool(
        settingsRaw.analyticsConsent,
        def.settings.analyticsConsent,
      ),
    },
    progression: {
      highestUnlockedShiftIndex: Math.min(72, highestUnlocked),
      totalTips: asNonNegInt(progRaw.totalTips, 0),
      tipsBalance,
      xp: asNonNegInt(progRaw.xp, 0),
      shiftRecords,
      overtimeBestWaves: asNonNegInt(progRaw.overtimeBestWaves, 0),
      overtimeBestTips: asNonNegInt(progRaw.overtimeBestTips, 0),
    },
    daily: {
      lastPlayedUtcDate:
        typeof dailyRaw.lastPlayedUtcDate === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(dailyRaw.lastPlayedUtcDate)
          ? dailyRaw.lastPlayedUtcDate
          : null,
      completedUtcDates,
      currentStreak: asNonNegInt(dailyRaw.currentStreak, 0),
      bestStreak: asNonNegInt(dailyRaw.bestStreak, 0),
      streakShields: Math.min(2, asNonNegInt(dailyRaw.streakShields, 0)),
      maxObservedUtcMs: asNonNegInt(dailyRaw.maxObservedUtcMs, nowUtcMs),
    },
    cosmetics: {
      unlockedIds: Array.from(unlockedSet),
      equippedRopeId: pickEquipped(cosmRaw.equippedRopeId, def.cosmetics.equippedRopeId),
      equippedStampId: pickEquipped(cosmRaw.equippedStampId, def.cosmetics.equippedStampId),
      equippedTrailId: pickEquipped(cosmRaw.equippedTrailId, def.cosmetics.equippedTrailId),
      equippedThemeId: pickEquipped(cosmRaw.equippedThemeId, def.cosmetics.equippedThemeId),
    },
    achievements,
    stats: {
      totalShifts: asNonNegInt(statsRaw.totalShifts, 0),
      totalShiftsCleared: asNonNegInt(statsRaw.totalShiftsCleared, 0),
      totalGuestsSorted: asNonNegInt(statsRaw.totalGuestsSorted, 0),
      totalVipSorted: asNonNegInt(statsRaw.totalVipSorted, 0),
      totalBounced: asNonNegInt(statsRaw.totalBounced, 0),
      bestFeverCombo: asNonNegInt(statsRaw.bestFeverCombo, 0),
      dailyCompletions: asNonNegInt(statsRaw.dailyCompletions, 0),
    },
    syncMeta: {
      revision: Math.max(1, asNonNegInt(syncRaw.revision, 1)),
      lastSyncedRevision: asNonNegInt(syncRaw.lastSyncedRevision, 0),
      lastSyncedAtUtc:
        typeof syncRaw.lastSyncedAtUtc === 'number' && Number.isFinite(syncRaw.lastSyncedAtUtc)
          ? syncRaw.lastSyncedAtUtc
          : null,
    },
  };

  return { data, healedFields: healed };
}
