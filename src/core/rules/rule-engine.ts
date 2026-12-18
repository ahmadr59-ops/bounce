import { getTraitMeta } from '../../config/traits.data';
import type {
  ActiveRuleState,
  DisasterType,
  GuestEntity,
  RuleEventType,
  RuleInstruction,
  SwipeDirection,
  TraitId,
} from '../types';

export function createInitialRuleState(): ActiveRuleState {
  return {
    bannedTraits: [],
    safePassTrait: null,
    vipCueTrait: null,
    vipCountdown: null,
  };
}

export function guestHasTrait(guest: GuestEntity, trait: TraitId): boolean {
  const { body, headwear, eyewear, prop } = guest.traits;
  switch (trait) {
    case `body:${body}`:
      return true;
    default:
      break;
  }
  if (headwear !== 'NONE' && trait === `head:${headwear}`) return true;
  if (eyewear !== 'NONE' && trait === `eye:${eyewear}`) return true;
  if (prop !== 'NONE' && trait === `prop:${prop}`) return true;
  return false;
}

export function applyRuleInstruction(
  state: ActiveRuleState,
  instruction: RuleInstruction,
): ActiveRuleState {
  switch (instruction.type) {
    case 'BAN_TRAIT': {
      if (!instruction.targetTrait) return state;
      if (state.bannedTraits.includes(instruction.targetTrait)) return state;
      return {
        ...state,
        bannedTraits: [...state.bannedTraits, instruction.targetTrait],
      };
    }

    case 'REPLACE_RULE': {
      const filtered = instruction.replaceOldTrait
        ? state.bannedTraits.filter((t) => t !== instruction.replaceOldTrait)
        : [...state.bannedTraits];
      if (instruction.targetTrait && !filtered.includes(instruction.targetTrait)) {
        filtered.push(instruction.targetTrait);
      }
      return {
        ...state,
        bannedTraits: filtered,
      };
    }

    case 'VIP_NTH_GUEST': {
      const count = Math.max(1, instruction.countAhead ?? 3);
      return {
        ...state,
        vipCountdown: count,
      };
    }

    case 'VIP_CUE_TRAIT': {
      return {
        ...state,
        vipCueTrait: instruction.targetTrait ?? null,
      };
    }

    case 'SAFE_PASS_EXCEPTION': {
      return {
        ...state,
        safePassTrait: instruction.exceptionTrait ?? null,
      };
    }
  }
}

export interface EvaluatedGuestDecision {
  readonly expectedAction: SwipeDirection;
  readonly matchedRuleType: RuleEventType | 'CLEAN_ADMIT';
  readonly culpritTrait?: TraitId;
  readonly disaster: DisasterType;
  readonly nextState: ActiveRuleState;
}

/**
 * Deterministic Zero-Contradiction Precedence:
 * 1. Active VIP Trigger (UP)
 * 2. Safe-Pass Exception (RIGHT)
 * 3. Active Ban Trait (LEFT)
 * 4. Clean Guest (RIGHT)
 */
export function evaluateGuestDecision(
  state: ActiveRuleState,
  guest: GuestEntity,
): EvaluatedGuestDecision {
  // Advance countdown state cleanly for subsequent guests
  const decrementedCountdown =
    state.vipCountdown !== null && state.vipCountdown > 1
      ? state.vipCountdown - 1
      : null;

  // Priority 1A: Count-based Prospective VIP trigger (vipCountdown === 1)
  if (state.vipCountdown === 1) {
    return {
      expectedAction: 'UP',
      matchedRuleType: 'VIP_NTH_GUEST',
      disaster: 'VIP_SNUB',
      nextState: {
        ...state,
        vipCountdown: null,
      },
    };
  }

  // Priority 1B: Event-based Prospective VIP cue trait
  if (state.vipCueTrait !== null && guestHasTrait(guest, state.vipCueTrait)) {
    const cue = state.vipCueTrait;
    return {
      expectedAction: 'UP',
      matchedRuleType: 'VIP_CUE_TRAIT',
      culpritTrait: cue,
      disaster: 'VIP_SNUB',
      nextState: {
        ...state,
        vipCountdown: decrementedCountdown,
        vipCueTrait: null,
      },
    };
  }

  const nextStateAfterCountdown: ActiveRuleState = {
    ...state,
    vipCountdown: decrementedCountdown,
  };

  // Priority 2: Safe-Pass Exception (overrides active bans)
  if (state.safePassTrait !== null && guestHasTrait(guest, state.safePassTrait)) {
    return {
      expectedAction: 'RIGHT',
      matchedRuleType: 'SAFE_PASS_EXCEPTION',
      culpritTrait: state.safePassTrait,
      disaster: getTraitMeta(state.safePassTrait).disaster,
      nextState: nextStateAfterCountdown,
    };
  }

  // Priority 3: Active Ban Traits
  for (const banned of state.bannedTraits) {
    if (guestHasTrait(guest, banned)) {
      return {
        expectedAction: 'LEFT',
        matchedRuleType: 'BAN_TRAIT',
        culpritTrait: banned,
        disaster: getTraitMeta(banned).disaster,
        nextState: nextStateAfterCountdown,
      };
    }
  }

  // Priority 4: Clean Guest Admit
  return {
    expectedAction: 'RIGHT',
    matchedRuleType: 'CLEAN_ADMIT',
    disaster: 'VIP_SNUB',
    nextState: nextStateAfterCountdown,
  };
}
