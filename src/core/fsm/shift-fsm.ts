import type { ShiftState } from '../types';

export class InvalidShiftTransitionError extends Error {
  public readonly from: ShiftState;
  public readonly to: ShiftState;

  constructor(from: ShiftState, to: ShiftState) {
    super(`Invalid ShiftFSM transition from '${from}' to '${to}'.`);
    this.name = 'InvalidShiftTransitionError';
    this.from = from;
    this.to = to;
  }
}

const ALLOWED_TRANSITIONS: Readonly<Record<ShiftState, readonly ShiftState[]>> = {
  MENU: ['READY', 'RULE_ANNOUNCE'],
  READY: ['RULE_ANNOUNCE', 'QUEUE_ACTIVE', 'MENU'],
  RULE_ANNOUNCE: ['QUEUE_ACTIVE', 'PAUSED', 'MENU'],
  QUEUE_ACTIVE: [
    'RULE_ANNOUNCE',
    'FLASHBACK_FEEDBACK',
    'WAVE_CHOICE',
    'SHIFT_CLEAR',
    'SHIFT_FIRED',
    'PAUSED',
    'MENU',
  ],
  FLASHBACK_FEEDBACK: ['QUEUE_ACTIVE', 'RULE_ANNOUNCE', 'SHIFT_CLEAR', 'SHIFT_FIRED', 'PAUSED', 'MENU'],
  PAUSED: ['RULE_ANNOUNCE', 'QUEUE_ACTIVE', 'FLASHBACK_FEEDBACK', 'MENU'],
  WAVE_CHOICE: ['RULE_ANNOUNCE', 'QUEUE_ACTIVE', 'SHIFT_CLEAR', 'MENU'],
  SHIFT_CLEAR: ['RULE_ANNOUNCE', 'READY', 'MENU'],
  SHIFT_FIRED: ['RULE_ANNOUNCE', 'READY', 'MENU'],
};

const PAUSABLE_STATES: ReadonlySet<ShiftState> = new Set([
  'RULE_ANNOUNCE',
  'QUEUE_ACTIVE',
  'FLASHBACK_FEEDBACK',
]);

export class ShiftFSM {
  private state: ShiftState;
  private resumeTarget: ShiftState | null = null;

  constructor(initialState: ShiftState = 'MENU') {
    this.state = initialState;
  }

  public getState(): ShiftState {
    return this.state;
  }

  public getResumeTarget(): ShiftState | null {
    return this.resumeTarget;
  }

  public isBlindPaused(): boolean {
    return this.state === 'PAUSED';
  }

  public canTransition(to: ShiftState): boolean {
    return ALLOWED_TRANSITIONS[this.state].includes(to);
  }

  public transition(to: ShiftState): ShiftState {
    if (!this.canTransition(to)) {
      throw new InvalidShiftTransitionError(this.state, to);
    }
    if (to !== 'PAUSED') {
      this.resumeTarget = null;
    }
    this.state = to;
    return this.state;
  }

  public canPause(): boolean {
    return PAUSABLE_STATES.has(this.state);
  }

  public pause(): ShiftState {
    if (!this.canPause()) {
      throw new InvalidShiftTransitionError(this.state, 'PAUSED');
    }
    this.resumeTarget = this.state;
    this.state = 'PAUSED';
    return this.state;
  }

  public resume(): ShiftState {
    if (this.state !== 'PAUSED' || this.resumeTarget === null) {
      throw new InvalidShiftTransitionError(this.state, this.resumeTarget ?? 'QUEUE_ACTIVE');
    }
    const target = this.resumeTarget;
    this.resumeTarget = null;
    this.state = target;
    return this.state;
  }

  public reset(to: ShiftState = 'MENU'): void {
    this.resumeTarget = null;
    this.state = to;
  }
}
