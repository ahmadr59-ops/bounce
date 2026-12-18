import { describe, expect, it } from 'vitest';
import { CLUB_1_HANDCRAFTED } from '../../src/config/clubs.data';
import { generateDailyShift } from '../../src/core/generator/daily-generator';
import {
  generateProceduralShift,
  getCareerShifts,
} from '../../src/core/generator/shift-generator';
import { validateShiftFairness } from '../../src/core/generator/shift-validator';
import { evaluateGuestDecision, createInitialRuleState, applyRuleInstruction } from '../../src/core/rules/rule-engine';
import { ShiftController } from '../../src/core/simulation/shift-controller';
import type { ShiftDefinition } from '../../src/core/types';

function oraclePlayShift(shift: ShiftDefinition): { cleared: boolean; perfect: boolean } {
  const ctrl = new ShiftController([shift]);
  ctrl.startShift(0);
  let state = createInitialRuleState();

  for (let i = 0; i < shift.guests.length; i++) {
    for (const r of shift.ruleTimeline) {
      if (r.atGuestIndex === i) {
        state = applyRuleInstruction(state, r);
      }
    }
    while (ctrl.getState() === 'RULE_ANNOUNCE') {
      ctrl.stepFixed(2.5);
    }
    const g = shift.guests[i]!;
    const evalRes = evaluateGuestDecision(state, g);
    state = evalRes.nextState;
    ctrl.submitSwipe(evalRes.expectedAction);
  }

  const snap = ctrl.getSnapshot();
  return {
    cleared: snap.state === 'SHIFT_CLEAR',
    perfect: snap.lastResult?.perfectShift ?? false,
  };
}

describe('Automated Fairness & Balance Simulations', () => {
  it('validates all 10 handcrafted Club 1 shifts and clears them cleanly with oracle bot', () => {
    expect(CLUB_1_HANDCRAFTED.length).toBe(10);
    for (const shift of CLUB_1_HANDCRAFTED) {
      const report = validateShiftFairness(shift);
      expect(report.fair, `${shift.id}: ${report.reason}`).toBe(true);
      const run = oraclePlayShift(shift);
      expect(run.cleared).toBe(true);
      expect(run.perfect).toBe(true);
    }
  });

  it('validates all 72 Career Campaign shifts (6 Clubs x 12 Shifts)', () => {
    const career = getCareerShifts();
    expect(career.length).toBe(72);
    for (const shift of career) {
      const report = validateShiftFairness(shift);
      expect(report.fair, `${shift.id}: ${report.reason}`).toBe(true);
    }
  });

  it('passes zero-contradiction fairness validation across 1,000 procedural seeds', () => {
    for (let s = 1; s <= 1000; s++) {
      const shift = generateProceduralShift({
        id: `sim-${s}`,
        clubIndex: s % 6,
        shiftInClub: (s % 12) + 1,
        seed: s * 7919,
      });
      const report = validateShiftFairness(shift);
      expect(report.fair, `Seed ${s} failed: ${report.reason}`).toBe(true);
    }
  });

  it('validates 365 consecutive UTC Daily Guestlist seeds', () => {
    const startMs = Date.UTC(2026, 0, 1);
    for (let d = 0; d < 365; d++) {
      const iso = new Date(startMs + d * 86_400_000).toISOString().slice(0, 10);
      const daily = generateDailyShift(iso);
      const report = validateShiftFairness(daily);
      expect(report.fair, `Daily ${iso} failed: ${report.reason}`).toBe(true);
    }
  });
});
