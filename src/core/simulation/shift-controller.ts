import { BALANCE } from '../../config/balance.config';
import { ShiftFSM } from '../fsm/shift-fsm';
import {
  applyRuleInstruction,
  createInitialRuleState,
  evaluateGuestDecision,
} from '../rules/rule-engine';
import type {
  ActiveRuleState,
  DecisionOutcome,
  DisasterType,
  GuestEntity,
  PlayMode,
  RuleInstruction,
  ShiftDefinition,
  ShiftResult,
  ShiftState,
  SwipeDirection,
  TraitId,
} from '../types';

export interface ShiftEvents {
  readonly onStateChange?: (from: ShiftState, to: ShiftState) => void;
  readonly onRuleAnnounced?: (instruction: RuleInstruction) => void;
  readonly onGuestSorted?: (guest: GuestEntity, outcome: DecisionOutcome, combo: number, feverMult: number) => void;
  readonly onMistake?: (guest: GuestEntity, outcome: DecisionOutcome, heartsLeft: number) => void;
  readonly onShiftComplete?: (result: ShiftResult) => void;
}

export interface LoadShiftOptions {
  readonly mode?: PlayMode;
  readonly shiftIndex?: number;
  readonly challengeTargetTips?: number | null;
  readonly overtimeMultiplier?: number;
}

export interface ShiftSnapshot {
  readonly state: ShiftState;
  readonly blindPaused: boolean;
  readonly mode: PlayMode;
  readonly shiftIndex: number;
  readonly totalShifts: number;
  readonly shift: ShiftDefinition;
  readonly guestIndex: number;
  readonly totalGuests: number;
  readonly currentGuest: GuestEntity | null;
  readonly nextGuest: GuestEntity | null;
  readonly patienceRatio: number;
  readonly heartsRemaining: number;
  readonly maxHearts: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly feverMultiplier: number;
  readonly shiftTips: number;
  readonly activeRules: ActiveRuleState;
  readonly announcedRule: RuleInstruction | null;
  readonly announceTimerMs: number;
  readonly flashbackOutcome: DecisionOutcome | null;
  readonly flashbackTimerMs: number;
  readonly lastResult: ShiftResult | null;
  readonly consecutiveFails: number;
  readonly assistAvailable: boolean;
  readonly assistActive: boolean;
  readonly challengeTargetTips: number | null;
  readonly overtimeMultiplier: number;
}

function computeFeverMultiplier(combo: number): number {
  const thresholds = BALANCE.scoring.feverThresholds;
  let mult = 1;
  for (let i = 0; i < thresholds.length; i++) {
    const t = thresholds[i];
    if (t !== undefined && combo >= t) {
      mult = i + 1;
    }
  }
  return Math.min(BALANCE.scoring.maxFeverMultiplier, mult);
}

export class ShiftController {
  private shifts: readonly ShiftDefinition[];
  private readonly fsm = new ShiftFSM('MENU');
  private readonly events: ShiftEvents;

  private mode: PlayMode = 'CAREER';
  private shiftIndex = 0;
  private challengeTargetTips: number | null = null;
  private overtimeMultiplier = 1.0;

  private guestIndex = 0;
  private ruleState: ActiveRuleState = createInitialRuleState();
  private pendingAnnouncements: RuleInstruction[] = [];
  private announcedRule: RuleInstruction | null = null;
  private announceElapsedMs = 0;

  private guestPatienceRemainingMs: number = BALANCE.timers.basePatienceMs;
  private guestElapsedMs = 0;

  private flashbackTimerMs = 0;
  private flashbackOutcome: DecisionOutcome | null = null;

  private heartsRemaining: number = BALANCE.scoring.startingHearts;
  private combo = 0;
  private maxCombo = 0;
  private shiftTips = 0;
  private correctCount = 0;
  private mistakeCount = 0;
  private lastDisaster: DisasterType | undefined;
  private lastCulpritTrait: TraitId | undefined;
  private lastViolatedRule: RuleInstruction['type'] | undefined;
  private lastResult: ShiftResult | null = null;

  private consecutiveFails = 0;
  private assistActive = false;

  constructor(shifts: readonly ShiftDefinition[], events: ShiftEvents = {}) {
    if (shifts.length === 0) {
      throw new Error('ShiftController requires at least one shift.');
    }
    this.shifts = shifts;
    this.events = events;
    this.resetShiftRuntime();
  }

  public getState(): ShiftState {
    return this.fsm.getState();
  }

  public getMode(): PlayMode {
    return this.mode;
  }

  public getCurrentShift(): ShiftDefinition {
    const shift = this.shifts[this.shiftIndex];
    if (!shift) {
      throw new Error(`Invalid shift index ${this.shiftIndex}`);
    }
    return shift;
  }

  public loadShifts(shifts: readonly ShiftDefinition[], options: LoadShiftOptions = {}): void {
    if (shifts.length === 0) {
      throw new Error('Cannot load empty shift list.');
    }
    this.shifts = shifts;
    this.mode = options.mode ?? 'CAREER';
    this.shiftIndex = Math.max(0, Math.min(shifts.length - 1, options.shiftIndex ?? 0));
    this.challengeTargetTips = options.challengeTargetTips ?? null;
    this.overtimeMultiplier = options.overtimeMultiplier ?? 1.0;
    this.consecutiveFails = 0;
    this.resetShiftRuntime();
  }

  public startShift(shiftIndex?: number): void {
    const prev = this.fsm.getState();
    if (shiftIndex !== undefined) {
      this.shiftIndex = Math.max(0, Math.min(this.shifts.length - 1, shiftIndex));
    }
    this.fsm.reset('READY');
    this.resetShiftRuntime();
    this.beginRulesForCurrentGuest(prev);
  }

  public retryCurrentShift(): void {
    const prev = this.fsm.getState();
    this.resetShiftRuntime();
    this.beginRulesForCurrentGuest(prev);
  }

  public advanceNextShift(): boolean {
    if (this.fsm.getState() !== 'SHIFT_CLEAR' && this.fsm.getState() !== 'WAVE_CHOICE') {
      return false;
    }
    if (this.shiftIndex + 1 >= this.shifts.length) {
      return false;
    }
    this.shiftIndex += 1;
    this.consecutiveFails = 0;
    this.resetShiftRuntime();
    this.beginRulesForCurrentGuest();
    return true;
  }

  public appendOvertimeWave(nextShift: ShiftDefinition, nextMultiplier: number): void {
    this.shifts = [...this.shifts, nextShift];
    this.overtimeMultiplier = nextMultiplier;
    this.shiftIndex = this.shifts.length - 1;
    this.resetShiftRuntime();
    this.beginRulesForCurrentGuest();
  }

  public clockOutOvertime(): void {
    if (this.fsm.getState() !== 'WAVE_CHOICE') return;
    this.finishShift(true);
  }

  public isAssistAvailable(): boolean {
    return this.mode === 'CAREER' && this.consecutiveFails >= 4;
  }

  public activateAssist(): boolean {
    if (!this.isAssistAvailable()) return false;
    this.assistActive = true;
    return true;
  }

  public returnToMenu(): void {
    const prev = this.fsm.getState();
    this.fsm.reset('MENU');
    this.resetShiftRuntime();
    if (prev !== 'MENU') {
      this.events.onStateChange?.(prev, 'MENU');
    }
  }

  public pause(): boolean {
    if (!this.fsm.canPause()) return false;
    const prev = this.fsm.getState();
    const next = this.fsm.pause();
    this.events.onStateChange?.(prev, next);
    return true;
  }

  public resume(): boolean {
    if (this.fsm.getState() !== 'PAUSED') return false;
    const prev = this.fsm.getState();
    const next = this.fsm.resume();
    this.events.onStateChange?.(prev, next);
    return true;
  }

  public skipRuleAnnouncement(): boolean {
    if (this.fsm.getState() !== 'RULE_ANNOUNCE') return false;
    if (this.announceElapsedMs < BALANCE.timers.ruleMinSkipMs) return false;
    this.advanceAnnouncementQueue();
    return true;
  }

  public submitSwipe(direction: SwipeDirection): DecisionOutcome | null {
    if (this.fsm.getState() !== 'QUEUE_ACTIVE') return null;
    const shift = this.getCurrentShift();
    const guest = shift.guests[this.guestIndex];
    if (!guest) return null;

    const evaluated = evaluateGuestDecision(this.ruleState, guest);
    this.ruleState = evaluated.nextState;

    const correct = direction === evaluated.expectedAction;
    const reactionMs = Math.round(this.guestElapsedMs);

    if (correct) {
      this.combo += 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.correctCount += 1;

      const feverMult = computeFeverMultiplier(this.combo);
      const base =
        evaluated.expectedAction === 'UP'
          ? BALANCE.scoring.vipBonusTips
          : BALANCE.scoring.baseSortTips;
      const patienceRatio = Math.max(0, this.guestPatienceRemainingMs / guest.patienceDurationMs);
      const speedBonus = Math.round(patienceRatio * BALANCE.scoring.maxSpeedBonusTips);
      const tipsEarned = Math.round((base + speedBonus) * feverMult * this.overtimeMultiplier);
      this.shiftTips += tipsEarned;

      const outcome: DecisionOutcome = {
        guestId: guest.id,
        action: direction,
        expectedAction: evaluated.expectedAction,
        correct: true,
        tipsEarned,
        reactionMs,
        disaster: evaluated.disaster,
      };
      this.events.onGuestSorted?.(guest, outcome, this.combo, feverMult);
      this.advanceToNextGuest();
      return outcome;
    }

    return this.handleMistake(guest, direction, evaluated);
  }

  public stepFixed(dtSec: number): void {
    const state = this.fsm.getState();
    if (state === 'PAUSED' || state === 'MENU' || state === 'READY') return;

    const dtMs = dtSec * 1000;

    if (state === 'RULE_ANNOUNCE') {
      this.announceElapsedMs += dtMs;
      if (this.announceElapsedMs >= BALANCE.timers.ruleAnnounceMs) {
        this.advanceAnnouncementQueue();
      }
      return;
    }

    if (state === 'FLASHBACK_FEEDBACK') {
      this.flashbackTimerMs = Math.max(0, this.flashbackTimerMs - dtMs);
      if (this.flashbackTimerMs <= 0) {
        this.flashbackOutcome = null;
        if (this.heartsRemaining <= 0) {
          this.finishShift(false);
        } else {
          this.advanceToNextGuest();
        }
      }
      return;
    }

    if (state === 'QUEUE_ACTIVE') {
      const shift = this.getCurrentShift();
      const guest = shift.guests[this.guestIndex];
      if (!guest) return;

      this.guestElapsedMs += dtMs;
      this.guestPatienceRemainingMs = Math.max(0, this.guestPatienceRemainingMs - dtMs);
      if (this.guestPatienceRemainingMs <= 0) {
        const evaluated = evaluateGuestDecision(this.ruleState, guest);
        this.ruleState = evaluated.nextState;
        this.handleMistake(guest, 'TIMEOUT', evaluated);
      }
    }
  }

  public getSnapshot(): ShiftSnapshot {
    const shift = this.getCurrentShift();
    const state = this.fsm.getState();
    const currentGuest = shift.guests[this.guestIndex] ?? null;
    const nextGuest = shift.guests[this.guestIndex + 1] ?? null;
    const patienceRatio = currentGuest
      ? Math.max(0, Math.min(1, this.guestPatienceRemainingMs / currentGuest.patienceDurationMs))
      : 1;

    return {
      state,
      blindPaused: this.fsm.isBlindPaused(),
      mode: this.mode,
      shiftIndex: this.shiftIndex,
      totalShifts: this.shifts.length,
      shift,
      guestIndex: this.guestIndex,
      totalGuests: shift.guests.length,
      currentGuest,
      nextGuest,
      patienceRatio,
      heartsRemaining: this.heartsRemaining,
      maxHearts: BALANCE.scoring.startingHearts,
      combo: this.combo,
      maxCombo: this.maxCombo,
      feverMultiplier: computeFeverMultiplier(this.combo),
      shiftTips: this.shiftTips,
      activeRules: this.ruleState,
      announcedRule: this.announcedRule,
      announceTimerMs: Math.max(0, BALANCE.timers.ruleAnnounceMs - this.announceElapsedMs),
      flashbackOutcome: this.flashbackOutcome,
      flashbackTimerMs: this.flashbackTimerMs,
      lastResult: this.lastResult,
      consecutiveFails: this.consecutiveFails,
      assistAvailable: this.isAssistAvailable(),
      assistActive: this.assistActive,
      challengeTargetTips: this.challengeTargetTips,
      overtimeMultiplier: this.overtimeMultiplier,
    };
  }

  private handleMistake(
    guest: GuestEntity,
    action: SwipeDirection | 'TIMEOUT',
    evaluated: ReturnType<typeof evaluateGuestDecision>,
  ): DecisionOutcome {
    this.combo = 0;
    this.mistakeCount += 1;
    this.heartsRemaining = Math.max(0, this.heartsRemaining - 1);
    this.lastDisaster = evaluated.disaster;
    this.lastCulpritTrait = evaluated.culpritTrait;
    this.lastViolatedRule =
      evaluated.matchedRuleType === 'CLEAN_ADMIT' ? undefined : evaluated.matchedRuleType;

    const outcome: DecisionOutcome = {
      guestId: guest.id,
      action,
      expectedAction: evaluated.expectedAction,
      correct: false,
      tipsEarned: 0,
      reactionMs: Math.round(this.guestElapsedMs),
      violatedRule: this.lastViolatedRule,
      culpritTrait: evaluated.culpritTrait,
      disaster: evaluated.disaster,
    };

    this.flashbackOutcome = outcome;
    this.flashbackTimerMs = BALANCE.timers.flashbackMs;
    this.events.onMistake?.(guest, outcome, this.heartsRemaining);
    this.transitionTo('FLASHBACK_FEEDBACK');
    return outcome;
  }

  private beginRulesForCurrentGuest(overrideFrom?: ShiftState): void {
    const shift = this.getCurrentShift();
    const guest = shift.guests[this.guestIndex];
    if (!guest) {
      this.finishShift(true);
      return;
    }

    this.guestPatienceRemainingMs = guest.patienceDurationMs;
    this.guestElapsedMs = 0;

    const dueRules = shift.ruleTimeline.filter((r) => r.atGuestIndex === this.guestIndex);
    if (dueRules.length > 0) {
      this.pendingAnnouncements = [...dueRules];
      this.presentNextRuleAnnouncement(overrideFrom);
    } else {
      this.transitionTo('QUEUE_ACTIVE', overrideFrom);
    }
  }

  private presentNextRuleAnnouncement(overrideFrom?: ShiftState): void {
    const nextRule = this.pendingAnnouncements.shift() ?? null;
    if (!nextRule) {
      this.announcedRule = null;
      this.transitionTo('QUEUE_ACTIVE', overrideFrom);
      return;
    }
    this.ruleState = applyRuleInstruction(this.ruleState, nextRule);
    this.announcedRule = nextRule;
    this.announceElapsedMs = 0;
    this.events.onRuleAnnounced?.(nextRule);
    this.transitionTo('RULE_ANNOUNCE', overrideFrom);
  }

  private advanceAnnouncementQueue(): void {
    if (this.pendingAnnouncements.length > 0) {
      this.presentNextRuleAnnouncement();
    } else {
      this.announcedRule = null;
      this.transitionTo('QUEUE_ACTIVE');
    }
  }

  private advanceToNextGuest(): void {
    const shift = this.getCurrentShift();
    if (this.guestIndex + 1 >= shift.guests.length) {
      if (this.mode === 'OVERTIME') {
        this.transitionTo('WAVE_CHOICE');
      } else {
        this.finishShift(true);
      }
      return;
    }
    this.guestIndex += 1;
    this.beginRulesForCurrentGuest();
  }

  private finishShift(cleared: boolean): void {
    const shift = this.getCurrentShift();
    if (!cleared) {
      this.consecutiveFails += 1;
    } else {
      this.consecutiveFails = 0;
    }

    let stars: 0 | 1 | 2 | 3 = 0;
    if (cleared) {
      if (this.assistActive) {
        stars = 1;
      } else if (this.mistakeCount === 0) {
        stars = 3;
      } else if (this.mistakeCount === 1) {
        stars = 2;
      } else {
        stars = 1;
      }
    }

    const result: ShiftResult = {
      cleared,
      mode: this.mode,
      shiftId: shift.id,
      totalTips: this.shiftTips,
      correctCount: this.correctCount,
      mistakeCount: this.mistakeCount,
      maxCombo: this.maxCombo,
      stars,
      perfectShift: cleared && this.mistakeCount === 0 && !this.assistActive,
      lastDisaster: this.lastDisaster,
      lastCulpritTrait: this.lastCulpritTrait,
      lastViolatedRule: this.lastViolatedRule,
    };
    this.lastResult = result;
    this.transitionTo(cleared ? 'SHIFT_CLEAR' : 'SHIFT_FIRED');
    this.events.onShiftComplete?.(result);
  }

  private resetShiftRuntime(): void {
    const shift = this.getCurrentShift();
    this.guestIndex = 0;
    this.ruleState = createInitialRuleState();
    this.pendingAnnouncements = [];
    this.announcedRule = null;
    this.announceElapsedMs = 0;
    this.guestPatienceRemainingMs = shift.guests[0]?.patienceDurationMs ?? BALANCE.timers.basePatienceMs;
    this.guestElapsedMs = 0;
    this.flashbackTimerMs = 0;
    this.flashbackOutcome = null;
    this.heartsRemaining = BALANCE.scoring.startingHearts;
    this.combo = 0;
    this.maxCombo = 0;
    this.shiftTips = 0;
    this.correctCount = 0;
    this.mistakeCount = 0;
    this.lastDisaster = undefined;
    this.lastCulpritTrait = undefined;
    this.lastViolatedRule = undefined;
    this.lastResult = null;
    this.assistActive = false;
  }

  private transitionTo(to: ShiftState, overrideFrom?: ShiftState): void {
    const current = this.fsm.getState();
    if (current === to && !overrideFrom) {
      return;
    }
    const from = overrideFrom ?? current;
    this.fsm.transition(to);
    this.events.onStateChange?.(from, to);
  }
}
