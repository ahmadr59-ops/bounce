import { seedFromDateString } from '../prng/hash';
import type { ShiftDefinition } from '../types';
import { generateProceduralShift } from './shift-generator';

/**
 * Generates Tonight's Guestlist (Daily Shift) seeded deterministically by UTC date.
 * Guarantees at least one REPLACE_RULE and one VIP trigger for cognitive variety.
 */
export function generateDailyShift(utcDate: string): ShiftDefinition {
  return generateProceduralShift({
    id: `daily-${utcDate}`,
    clubIndex: 4,
    shiftInClub: 6,
    seed: seedFromDateString(utcDate),
    guestCount: 18,
    forceDailyMix: true,
  });
}
