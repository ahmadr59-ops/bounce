import { describe, expect, it } from 'vitest';
import {
  applyRuleInstruction,
  createInitialRuleState,
  evaluateGuestDecision,
  guestHasTrait,
} from '../../src/core/rules/rule-engine';
import type { GuestEntity } from '../../src/core/types';

function makeGuest(overrides: Partial<GuestEntity['traits']> = {}): GuestEntity {
  return {
    id: 'g-test',
    indexInShift: 0,
    patienceDurationMs: 4000,
    traits: {
      body: 'ROUND',
      headwear: 'NONE',
      eyewear: 'NONE',
      prop: 'NONE',
      accentHue: 180,
      ...overrides,
    },
  };
}

describe('Rule Engine & Precedence', () => {
  it('detects guest traits across body, headwear, eyewear, and prop', () => {
    const g = makeGuest({ body: 'CAT', headwear: 'CROWN', eyewear: 'SHADES', prop: 'BOOMBOX' });
    expect(guestHasTrait(g, 'body:CAT')).toBe(true);
    expect(guestHasTrait(g, 'head:CROWN')).toBe(true);
    expect(guestHasTrait(g, 'eye:SHADES')).toBe(true);
    expect(guestHasTrait(g, 'prop:BOOMBOX')).toBe(true);
    expect(guestHasTrait(g, 'prop:COFFEE')).toBe(false);
  });

  it('enforces BAN_TRAIT and REPLACE_RULE updates', () => {
    let state = createInitialRuleState();
    state = applyRuleInstruction(state, {
      id: 'r1',
      atGuestIndex: 0,
      type: 'BAN_TRAIT',
      targetTrait: 'prop:COFFEE',
    });
    expect(state.bannedTraits).toEqual(['prop:COFFEE']);

    state = applyRuleInstruction(state, {
      id: 'r2',
      atGuestIndex: 2,
      type: 'REPLACE_RULE',
      replaceOldTrait: 'prop:COFFEE',
      targetTrait: 'head:HORNS',
    });
    expect(state.bannedTraits).toEqual(['head:HORNS']);

    const coffeeGuest = makeGuest({ prop: 'COFFEE' });
    const hornsGuest = makeGuest({ headwear: 'HORNS' });
    expect(evaluateGuestDecision(state, coffeeGuest).expectedAction).toBe('RIGHT');
    expect(evaluateGuestDecision(state, hornsGuest).expectedAction).toBe('LEFT');
  });

  it('enforces strict precedence: VIP > SafePass > Ban > Admit', () => {
    let state = createInitialRuleState();
    state = applyRuleInstruction(state, {
      id: 'ban-cat',
      atGuestIndex: 0,
      type: 'BAN_TRAIT',
      targetTrait: 'body:CAT',
    });
    state = applyRuleInstruction(state, {
      id: 'safe-crown',
      atGuestIndex: 0,
      type: 'SAFE_PASS_EXCEPTION',
      exceptionTrait: 'head:CROWN',
    });
    state = applyRuleInstruction(state, {
      id: 'vip-shades',
      atGuestIndex: 0,
      type: 'VIP_CUE_TRAIT',
      targetTrait: 'eye:SHADES',
    });

    // Has BOTH VIP cue + SafePass + Banned trait -> VIP wins (UP) and clears vipCueTrait
    const megaGuest = makeGuest({ body: 'CAT', headwear: 'CROWN', eyewear: 'SHADES' });
    const resVip = evaluateGuestDecision(state, megaGuest);
    expect(resVip.expectedAction).toBe('UP');
    expect(resVip.nextState.vipCueTrait).toBeNull();

    // Has SafePass + Banned trait -> SafePass wins (RIGHT)
    const royalCat = makeGuest({ body: 'CAT', headwear: 'CROWN' });
    const resSafe = evaluateGuestDecision(resVip.nextState, royalCat);
    expect(resSafe.expectedAction).toBe('RIGHT');

    // Has only Banned trait -> Ban (LEFT)
    const plainCat = makeGuest({ body: 'CAT' });
    expect(evaluateGuestDecision(resSafe.nextState, plainCat).expectedAction).toBe('LEFT');
  });

  it('decrements VIP_NTH_GUEST countdown and triggers UP on 1', () => {
    let state = createInitialRuleState();
    state = applyRuleInstruction(state, {
      id: 'vip-3',
      atGuestIndex: 0,
      type: 'VIP_NTH_GUEST',
      countAhead: 3,
    });

    const g = makeGuest();
    const r1 = evaluateGuestDecision(state, g);
    expect(r1.expectedAction).toBe('RIGHT');
    expect(r1.nextState.vipCountdown).toBe(2);

    const r2 = evaluateGuestDecision(r1.nextState, g);
    expect(r2.expectedAction).toBe('RIGHT');
    expect(r2.nextState.vipCountdown).toBe(1);

    const r3 = evaluateGuestDecision(r2.nextState, g);
    expect(r3.expectedAction).toBe('UP');
    expect(r3.nextState.vipCountdown).toBeNull();
  });
});
