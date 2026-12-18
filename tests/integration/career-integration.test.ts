import { describe, expect, it } from 'vitest';
import { getCareerShifts } from '../../src/core/generator/shift-generator';
import {
  applyShiftResultToSave,
  computeMasteryRank,
  purchaseOrEquipCosmetic,
} from '../../src/core/progression/career-engine';
import {
  applyRuleInstruction,
  createInitialRuleState,
  evaluateGuestDecision,
} from '../../src/core/rules/rule-engine';
import { ShiftController } from '../../src/core/simulation/shift-controller';
import { InMemoryStorageBackend, SaveManager } from '../../src/services/storage.adapter';
import { LocalTimeService } from '../../src/services/time.adapter';

describe('Career Progression, Locker & Save Integration', () => {
  it('simulates completing Shift 1, saving, reloading, buying cosmetic, and updating daily streak', () => {
    const backend = new InMemoryStorageBackend();
    const now = Date.UTC(2026, 11, 18, 10, 0, 0);
    const saveMgr = new SaveManager(backend, () => now);
    const timeSvc = new LocalTimeService(() => now);
    let save = saveMgr.load();

    const shifts = getCareerShifts();
    let vipCount = 0;
    let bouncedCount = 0;

    const ctrl = new ShiftController(shifts, {
      onGuestSorted: (_guest, outcome) => {
        if (outcome.action === 'UP') vipCount++;
        if (outcome.action === 'LEFT') bouncedCount++;
      },
    });
    ctrl.startShift(0);

    let rules = createInitialRuleState();
    const shift = shifts[0]!;
    for (let i = 0; i < shift.guests.length; i++) {
      for (const r of shift.ruleTimeline) {
        if (r.atGuestIndex === i) rules = applyRuleInstruction(rules, r);
      }
      while (ctrl.getState() === 'RULE_ANNOUNCE') {
        ctrl.stepFixed(2.5);
      }
      const res = evaluateGuestDecision(rules, shift.guests[i]!);
      rules = res.nextState;
      ctrl.submitSwipe(res.expectedAction);
    }

    const result = ctrl.getSnapshot().lastResult!;
    expect(result.cleared).toBe(true);

    const applied = applyShiftResultToSave(
      save,
      result,
      0,
      'CAREER',
      vipCount,
      bouncedCount,
      now,
    );
    save = applied.nextSave;
    expect(save.progression.highestUnlockedShiftIndex).toBe(1);
    expect(applied.newlyUnlockedAchievements).toContain('first_shift');
    expect(computeMasteryRank(save.progression.xp).currentXp).toBeGreaterThan(0);

    // Purchase a 600-tip cosmetic (gold_chain rope = 600)
    const buy = purchaseOrEquipCosmetic(save, 'rope_gold');
    expect(buy.success).toBe(true);
    save = buy.nextSave;
    expect(save.cosmetics.equippedRopeId).toBe('rope_gold');

    // Complete daily
    const dailyOut = timeSvc.applyDailyCompletion(save.daily, now);
    save = {
      ...save,
      daily: dailyOut.nextDaily,
      stats: { ...save.stats, dailyCompletions: save.stats.dailyCompletions + 1 },
    };

    expect(saveMgr.save(save)).toBe(true);

    // Reload from fresh SaveManager instance using same backend
    const reloaded = new SaveManager(backend, () => now).load();
    expect(reloaded.progression.highestUnlockedShiftIndex).toBe(1);
    expect(reloaded.cosmetics.equippedRopeId).toBe('rope_gold');
    expect(reloaded.daily.currentStreak).toBe(1);
  });
});
