import { BALANCE } from '../../config/balance.config';
import {
  applyRuleInstruction,
  createInitialRuleState,
  evaluateGuestDecision,
  guestHasTrait,
} from '../rules/rule-engine';
import type { ActiveRuleState, RuleInstruction, ShiftDefinition } from '../types';

export interface ShiftFairnessReport {
  readonly fair: boolean;
  readonly reason?: string;
}

/**
 * Verifies mathematically that a ShiftDefinition has zero ambiguous decisions,
 * zero overlapping VIP triggers, zero orphaned cue rules, and fair patience durations.
 */
export function validateShiftFairness(shift: ShiftDefinition): ShiftFairnessReport {
  if (shift.guests.length < 4) {
    return { fair: false, reason: 'Shift must contain at least 4 guests.' };
  }

  const rulesByGuest = new Map<number, RuleInstruction[]>();
  for (const r of shift.ruleTimeline) {
    if (r.atGuestIndex < 0 || r.atGuestIndex >= shift.guests.length) {
      return {
        fair: false,
        reason: `Rule ${r.id} targets out-of-bounds guest ${r.atGuestIndex}.`,
      };
    }
    const list = rulesByGuest.get(r.atGuestIndex) ?? [];
    list.push(r);
    rulesByGuest.set(r.atGuestIndex, list);
  }

  let state: ActiveRuleState = createInitialRuleState();

  for (let i = 0; i < shift.guests.length; i++) {
    const guest = shift.guests[i];
    if (!guest) {
      return { fair: false, reason: `Missing guest at index ${i}.` };
    }
    if (guest.patienceDurationMs < BALANCE.timers.minPatienceMs) {
      return {
        fair: false,
        reason: `Guest ${guest.id} patience (${guest.patienceDurationMs}ms) is below fair floor.`,
      };
    }

    const instructions = rulesByGuest.get(i) ?? [];
    for (const inst of instructions) {
      if (inst.type === 'BAN_TRAIT' && !inst.targetTrait) {
        return { fair: false, reason: `BAN_TRAIT ${inst.id} missing targetTrait.` };
      }
      if (inst.type === 'REPLACE_RULE') {
        if (!inst.targetTrait || !inst.replaceOldTrait) {
          return { fair: false, reason: `REPLACE_RULE ${inst.id} missing traits.` };
        }
        if (!state.bannedTraits.includes(inst.replaceOldTrait)) {
          return {
            fair: false,
            reason: `REPLACE_RULE ${inst.id} tries to remove inactive trait ${inst.replaceOldTrait}.`,
          };
        }
      }
      if (inst.type === 'VIP_NTH_GUEST') {
        if (state.vipCountdown !== null) {
          return { fair: false, reason: `Overlapping VIP_NTH_GUEST at ${inst.id}.` };
        }
        const ahead = inst.countAhead ?? 3;
        if (i + ahead - 1 >= shift.guests.length) {
          return {
            fair: false,
            reason: `VIP_NTH_GUEST ${inst.id} resolves past end of shift.`,
          };
        }
      }
      if (inst.type === 'VIP_CUE_TRAIT') {
        if (state.vipCueTrait !== null) {
          return { fair: false, reason: `Overlapping VIP_CUE_TRAIT at ${inst.id}.` };
        }
        if (!inst.targetTrait) {
          return { fair: false, reason: `VIP_CUE_TRAIT ${inst.id} missing targetTrait.` };
        }
        const cueExistsAhead = shift.guests
          .slice(i)
          .some((futureG) => guestHasTrait(futureG, inst.targetTrait!));
        if (!cueExistsAhead) {
          return {
            fair: false,
            reason: `VIP_CUE_TRAIT ${inst.id} (${inst.targetTrait}) never appears on subsequent guests.`,
          };
        }
      }

      state = applyRuleInstruction(state, inst);
    }

    // Ensure VIP_NTH_GUEST and VIP_CUE_TRAIT do not fire simultaneously on the exact same guest
    if (
      state.vipCountdown === 1 &&
      state.vipCueTrait !== null &&
      guestHasTrait(guest, state.vipCueTrait)
    ) {
      return {
        fair: false,
        reason: `Dual VIP trigger collision at guest index ${i}.`,
      };
    }

    const res = evaluateGuestDecision(state, guest);
    state = res.nextState;
  }

  if (state.vipCountdown !== null) {
    return { fair: false, reason: 'Unresolved VIP_NTH_GUEST countdown at shift end.' };
  }
  if (state.vipCueTrait !== null) {
    return { fair: false, reason: `Unresolved VIP_CUE_TRAIT (${state.vipCueTrait}) at shift end.` };
  }

  return { fair: true };
}
