import { describe, expect, it } from 'vitest';
import { InvalidShiftTransitionError, ShiftFSM } from '../../src/core/fsm/shift-fsm';

describe('ShiftFSM', () => {
  it('follows valid lifecycle transitions including Blind Pause resume', () => {
    const fsm = new ShiftFSM('MENU');
    expect(fsm.canTransition('READY')).toBe(true);
    fsm.transition('READY');
    fsm.transition('RULE_ANNOUNCE');
    fsm.transition('QUEUE_ACTIVE');

    fsm.pause();
    expect(fsm.getState()).toBe('PAUSED');
    expect(fsm.isBlindPaused()).toBe(true);

    const resumedTo = fsm.resume();
    expect(resumedTo).toBe('QUEUE_ACTIVE');
    expect(fsm.isBlindPaused()).toBe(false);

    fsm.transition('FLASHBACK_FEEDBACK');
    fsm.transition('SHIFT_CLEAR');
    expect(fsm.getState()).toBe('SHIFT_CLEAR');
  });

  it('rejects illegal transitions with InvalidShiftTransitionError', () => {
    const fsm = new ShiftFSM('MENU');
    expect(fsm.canTransition('SHIFT_CLEAR')).toBe(false);
    expect(() => fsm.transition('SHIFT_CLEAR')).toThrow(InvalidShiftTransitionError);
  });

  it('handles Wave Choice loop for Overtime', () => {
    const fsm = new ShiftFSM('QUEUE_ACTIVE');
    fsm.transition('WAVE_CHOICE');
    fsm.transition('RULE_ANNOUNCE');
    expect(fsm.getState()).toBe('RULE_ANNOUNCE');
  });
});
