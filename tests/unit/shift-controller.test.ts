import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/config/balance.config';
import { CLUB_1_HANDCRAFTED } from '../../src/config/clubs.data';
import { ShiftController } from '../../src/core/simulation/shift-controller';

describe('ShiftController Simulation', () => {
  it('freezes patience during RULE_ANNOUNCE and allows tap-to-skip after ruleMinSkipMs', () => {
    const ctrl = new ShiftController(CLUB_1_HANDCRAFTED);
    ctrl.startShift(0);
    expect(ctrl.getState()).toBe('RULE_ANNOUNCE');

    const before = ctrl.getSnapshot();
    expect(before.patienceRatio).toBe(1);

    // Too early to skip
    expect(ctrl.skipRuleAnnouncement()).toBe(false);

    // Step 500ms (< 2200ms announce, >= 450ms skip threshold)
    ctrl.stepFixed(0.5);
    expect(ctrl.getState()).toBe('RULE_ANNOUNCE');
    expect(ctrl.getSnapshot().patienceRatio).toBe(1);

    expect(ctrl.skipRuleAnnouncement()).toBe(true);
    expect(ctrl.getState()).toBe('QUEUE_ACTIVE');
  });

  it('handles timeout mistakes, FLASHBACK_FEEDBACK freeze, and SHIFT_FIRED after 3 hearts', () => {
    const ctrl = new ShiftController(CLUB_1_HANDCRAFTED);
    ctrl.startShift(0);
    ctrl.stepFixed(BALANCE.timers.ruleAnnounceMs / 1000);
    expect(ctrl.getState()).toBe('QUEUE_ACTIVE');

    // Lose 3 hearts via patience timeout
    for (let h = 3; h >= 1; h--) {
      if (ctrl.getState() === 'RULE_ANNOUNCE') {
        ctrl.stepFixed(BALANCE.timers.ruleAnnounceMs / 1000);
      }
      // Step 6s to guarantee timeout
      ctrl.stepFixed(6.0);
      expect(ctrl.getState()).toBe('FLASHBACK_FEEDBACK');
      expect(ctrl.getSnapshot().heartsRemaining).toBe(h - 1);

      // Step 1s to exit FLASHBACK_FEEDBACK
      ctrl.stepFixed(1.0);
    }

    expect(ctrl.getState()).toBe('SHIFT_FIRED');
    const snap = ctrl.getSnapshot();
    expect(snap.consecutiveFails).toBe(1);
    expect(snap.lastResult?.cleared).toBe(false);
    expect(snap.lastResult?.stars).toBe(0);
  });

  it('unlocks Career-only Dynamic Assist after 4 consecutive fails and caps stars at 1', () => {
    const ctrl = new ShiftController(CLUB_1_HANDCRAFTED);
    ctrl.startShift(0);

    for (let fail = 0; fail < 4; fail++) {
      if (fail > 0) ctrl.retryCurrentShift();
      for (let h = 0; h < 3; h++) {
        if (ctrl.getState() === 'RULE_ANNOUNCE') {
          ctrl.stepFixed(BALANCE.timers.ruleAnnounceMs / 1000);
        }
        ctrl.stepFixed(6.0);
        ctrl.stepFixed(1.0);
      }
      expect(ctrl.getState()).toBe('SHIFT_FIRED');
    }

    expect(ctrl.isAssistAvailable()).toBe(true);
    ctrl.retryCurrentShift();
    expect(ctrl.activateAssist()).toBe(true);

    // Finish Shift 1 with correct swipes
    const shift = CLUB_1_HANDCRAFTED[0]!;
    for (let i = 0; i < shift.guests.length; i++) {
      if (ctrl.getState() === 'RULE_ANNOUNCE') {
        ctrl.stepFixed(BALANCE.timers.ruleAnnounceMs / 1000);
      }
      const g = ctrl.getSnapshot().currentGuest!;
      const dir = g.traits.prop === 'COFFEE' ? 'LEFT' : 'RIGHT';
      const outcome = ctrl.submitSwipe(dir);
      expect(outcome?.correct).toBe(true);
    }

    expect(ctrl.getState()).toBe('SHIFT_CLEAR');
    expect(ctrl.getSnapshot().lastResult?.stars).toBe(1);
  });
});
