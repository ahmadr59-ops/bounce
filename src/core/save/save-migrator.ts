import type { SaveDataV1 } from '../types';
import {
  computePayloadChecksum,
  CURRENT_SAVE_SCHEMA_VERSION,
  sanitizeAndHealSave,
} from './save-schema';

export interface MigrationResult {
  readonly data: SaveDataV1;
  readonly migratedFromVersion: number;
  readonly checksumValid: boolean;
  readonly healedFields: readonly string[];
}

function migrateV0ToV1(rawV0: Record<string, unknown>, nowUtcMs: number): SaveDataV1 {
  const mapped: Record<string, unknown> = {
    playerId: rawV0.playerId,
    progression: {
      highestUnlockedShiftIndex: rawV0.unlockedShift ?? rawV0.highestUnlockedShiftIndex ?? 0,
      totalTips: rawV0.tips ?? rawV0.totalTips ?? 0,
      tipsBalance: rawV0.tipsBalance ?? rawV0.tips ?? 0,
      xp: rawV0.xp ?? 0,
      shiftRecords: rawV0.shiftRecords ?? {},
    },
    settings:
      typeof rawV0.settings === 'object' && rawV0.settings !== null
        ? rawV0.settings
        : { language: rawV0.language },
    daily: rawV0.daily ?? {},
    cosmetics: rawV0.cosmetics ?? {},
    achievements: rawV0.achievements ?? {},
    stats: rawV0.stats ?? {},
  };
  return sanitizeAndHealSave(mapped, nowUtcMs).data;
}

export function migrateSave(rawParsed: unknown, nowUtcMs = Date.now()): MigrationResult {
  if (typeof rawParsed !== 'object' || rawParsed === null || Array.isArray(rawParsed)) {
    const healed = sanitizeAndHealSave({}, nowUtcMs);
    return {
      data: healed.data,
      migratedFromVersion: 0,
      checksumValid: false,
      healedFields: ['root'],
    };
  }

  const obj = rawParsed as Record<string, unknown>;
  const version = typeof obj.schemaVersion === 'number' ? obj.schemaVersion : 0;

  if (version === 0) {
    return {
      data: migrateV0ToV1(obj, nowUtcMs),
      migratedFromVersion: 0,
      checksumValid: true,
      healedFields: [],
    };
  }

  if (version === CURRENT_SAVE_SCHEMA_VERSION && obj.payload !== undefined) {
    const healed = sanitizeAndHealSave(obj.payload, nowUtcMs);
    const expectedChecksum = computePayloadChecksum(healed.data);
    const checksumValid =
      typeof obj.checksum === 'string' &&
      obj.checksum === expectedChecksum &&
      healed.healedFields.length === 0;

    return {
      data: healed.data,
      migratedFromVersion: 1,
      checksumValid,
      healedFields: healed.healedFields,
    };
  }

  const healed = sanitizeAndHealSave(obj.payload ?? obj, nowUtcMs);
  return {
    data: healed.data,
    migratedFromVersion: version,
    checksumValid: false,
    healedFields: healed.healedFields,
  };
}
