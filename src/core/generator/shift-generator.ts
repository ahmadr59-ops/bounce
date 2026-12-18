import { BALANCE } from '../../config/balance.config';
import { CLUB_1_HANDCRAFTED, CLUB_META } from '../../config/clubs.data';
import { BANNABLE_TRAITS, VIP_CUE_TRAITS } from '../../config/traits.data';
import { fnv1a32 } from '../prng/hash';
import { createRng, type SeededRng } from '../prng/mulberry32';
import type {
  BodyShape,
  EyewearTrait,
  GuestEntity,
  GuestTraits,
  HeadwearTrait,
  PropTrait,
  RuleInstruction,
  ShiftDefinition,
  TraitId,
} from '../types';
import { validateShiftFairness } from './shift-validator';

const BODIES: readonly BodyShape[] = ['ROUND', 'BULKY', 'TALL', 'CAT'];
const HEADWEARS: readonly HeadwearTrait[] = ['NONE', 'NONE', 'CROWN', 'TOP_HAT', 'BEANIE', 'HORNS'];
const EYEWEARS: readonly EyewearTrait[] = ['NONE', 'NONE', 'SHADES', 'MONOCLE', 'STAR_GLASSES', 'VR_VISOR'];
const PROPS: readonly PropTrait[] = ['NONE', 'NONE', 'COFFEE', 'BOOMBOX', 'BALLOON', 'SKATEBOARD', 'VIP_PASS'];

function forceGuestTrait(traits: GuestTraits, trait: TraitId): GuestTraits {
  if (trait.startsWith('head:')) {
    return { ...traits, headwear: trait.slice(5) as HeadwearTrait };
  }
  if (trait.startsWith('eye:')) {
    return { ...traits, eyewear: trait.slice(4) as EyewearTrait };
  }
  if (trait.startsWith('prop:')) {
    return { ...traits, prop: trait.slice(5) as PropTrait };
  }
  if (trait.startsWith('body:')) {
    return { ...traits, body: trait.slice(5) as BodyShape };
  }
  return traits;
}

function stripGuestTrait(traits: GuestTraits, trait: TraitId): GuestTraits {
  if (trait.startsWith('head:') && `head:${traits.headwear}` === trait) {
    return { ...traits, headwear: 'NONE' };
  }
  if (trait.startsWith('eye:') && `eye:${traits.eyewear}` === trait) {
    return { ...traits, eyewear: 'NONE' };
  }
  if (trait.startsWith('prop:') && `prop:${traits.prop}` === trait) {
    return { ...traits, prop: 'NONE' };
  }
  return traits;
}

function randomGuestTraits(rng: SeededRng): GuestTraits {
  return {
    body: rng.pick(BODIES),
    headwear: rng.pick(HEADWEARS),
    eyewear: rng.pick(EYEWEARS),
    prop: rng.pick(PROPS),
    accentHue: rng.nextInt(0, 355),
  };
}

export interface GenerateShiftParams {
  readonly id: string;
  readonly clubIndex: number;
  readonly shiftInClub: number;
  readonly seed: number;
  readonly guestCount?: number;
  readonly forceDailyMix?: boolean;
}

export function generateProceduralShift(params: GenerateShiftParams): ShiftDefinition {
  const rng = createRng(params.seed);
  const { id, clubIndex, shiftInClub, forceDailyMix } = params;
  const isBreather = shiftInClub % 4 === 0 && !forceDailyMix;
  const isBoss = shiftInClub % 6 === 0;

  const guestCount =
    params.guestCount ??
    Math.min(24, 10 + clubIndex * 2 + (isBoss ? 3 : 0));

  const patienceMs = Math.max(
    BALANCE.timers.minPatienceMs,
    Math.round(BALANCE.timers.basePatienceMs - clubIndex * 280 - (isBoss ? 200 : 0)),
  );

  // Pick distinct non-colliding traits for bans, swap, VIP cue, and optional safe-pass
  const pool = [...BANNABLE_TRAITS];
  const pickDistinct = (exclude: Set<TraitId>): TraitId => {
    const avail = pool.filter((t) => !exclude.has(t));
    const chosen = rng.pick(avail.length > 0 ? avail : pool);
    exclude.add(chosen);
    return chosen;
  };

  const used = new Set<TraitId>();
  const ban1 = pickDistinct(used);
  const ban2 = pickDistinct(used);
  const banExtra = pickDistinct(used);

  const vipPool = VIP_CUE_TRAITS.filter((t) => !used.has(t));
  const vipCue = rng.pick(vipPool.length > 0 ? vipPool : VIP_CUE_TRAITS);
  used.add(vipCue);

  const safePassCandidate: TraitId = 'prop:VIP_PASS';
  const useSafePass = !used.has(safePassCandidate) && (clubIndex >= 4 || forceDailyMix);

  const ruleTimeline: RuleInstruction[] = [
    { id: `${id}-r0`, atGuestIndex: 0, type: 'BAN_TRAIT', targetTrait: ban1 },
  ];

  const swapIdx = Math.max(4, Math.floor(guestCount * 0.42));
  const useReplace = forceDailyMix || clubIndex >= 2 || isBoss;

  if (useReplace && !isBreather) {
    ruleTimeline.push({
      id: `${id}-r-swap`,
      atGuestIndex: swapIdx,
      type: 'REPLACE_RULE',
      replaceOldTrait: ban1,
      targetTrait: ban2,
    });
  }

  if ((clubIndex >= 3 || isBoss) && !isBreather) {
    ruleTimeline.push({
      id: `${id}-r-dbl`,
      atGuestIndex: Math.min(guestCount - 4, swapIdx + 2),
      type: 'BAN_TRAIT',
      targetTrait: banExtra,
    });
  }

  if (useSafePass && !isBreather) {
    ruleTimeline.push({
      id: `${id}-r-safe`,
      atGuestIndex: 2,
      type: 'SAFE_PASS_EXCEPTION',
      exceptionTrait: safePassCandidate,
    });
  }

  // Schedule 1 count-based VIP and 1 cue-based VIP cleanly separated
  const cueStartIdx = 1;
  const cueTargetIdx = Math.min(swapIdx - 1, Math.max(2, rng.nextInt(2, Math.max(2, swapIdx - 1))));
  const nthStartIdx = Math.min(guestCount - 4, swapIdx + 1);
  const nthCount = Math.min(3, guestCount - nthStartIdx);

  if (forceDailyMix || clubIndex >= 2 || isBreather) {
    ruleTimeline.push({
      id: `${id}-r-cue`,
      atGuestIndex: cueStartIdx,
      type: 'VIP_CUE_TRAIT',
      targetTrait: vipCue,
    });
  }

  if ((forceDailyMix || clubIndex >= 3 || isBoss) && nthCount >= 2 && nthStartIdx > cueTargetIdx) {
    ruleTimeline.push({
      id: `${id}-r-nth`,
      atGuestIndex: nthStartIdx,
      type: 'VIP_NTH_GUEST',
      countAhead: nthCount,
    });
  }

  // Build guests ensuring cueTargetIdx carries vipCue and no ambiguous overlap occurs
  const nthResolveIdx = nthStartIdx + nthCount - 1;
  const guests: GuestEntity[] = [];
  for (let i = 0; i < guestCount; i++) {
    let traits = randomGuestTraits(rng);
    // Avoid accidental early vipCue before cueTargetIdx so cue triggers at exact planned spot
    if (i >= cueStartIdx && i < cueTargetIdx) {
      traits = stripGuestTrait(traits, vipCue);
    }
    if (i === cueTargetIdx && (forceDailyMix || clubIndex >= 2 || isBreather)) {
      traits = forceGuestTrait(traits, vipCue);
    }
    if (i === nthResolveIdx) {
      traits = stripGuestTrait(traits, vipCue);
    }

    // Ensure at least ~35% of guests match active ban so player actively bounces!
    if (i !== cueTargetIdx && i !== nthResolveIdx && rng.next() < 0.36) {
      const activeBan = i >= swapIdx && useReplace && !isBreather ? ban2 : ban1;
      traits = forceGuestTrait(traits, activeBan);
    }

    guests.push({
      id: `${id}-g${i}`,
      indexInShift: i,
      traits,
      patienceDurationMs: patienceMs,
    });
  }

  const candidate: ShiftDefinition = {
    id,
    schemaVersion: 1,
    clubIndex,
    shiftInClub,
    seed: params.seed,
    guests,
    ruleTimeline,
    isBoss,
  };

  const report = validateShiftFairness(candidate);
  if (report.fair) {
    return candidate;
  }

  // Guaranteed deterministic safe fallback if edge-case collision occurred
  const fallbackGuests: GuestEntity[] = Array.from({ length: 10 }, (_, idx) => {
    let traits = randomGuestTraits(rng);
    traits = stripGuestTrait(traits, ban1);
    traits = stripGuestTrait(traits, ban2);
    if (idx === 1 || idx === 3) traits = forceGuestTrait(traits, ban1);
    if (idx === 6 || idx === 8) traits = forceGuestTrait(traits, ban2);
    return {
      id: `${id}-fb-g${idx}`,
      indexInShift: idx,
      traits,
      patienceDurationMs: patienceMs,
    };
  });

  return {
    id,
    schemaVersion: 1,
    clubIndex,
    shiftInClub,
    seed: params.seed,
    guests: fallbackGuests,
    ruleTimeline: [
      { id: `${id}-fb-r0`, atGuestIndex: 0, type: 'BAN_TRAIT', targetTrait: ban1 },
      { id: `${id}-fb-r1`, atGuestIndex: 5, type: 'REPLACE_RULE', replaceOldTrait: ban1, targetTrait: ban2 },
    ],
    isBoss,
  };
}

let cachedCareerShifts: readonly ShiftDefinition[] | null = null;

export function getCareerShifts(): readonly ShiftDefinition[] {
  if (cachedCareerShifts !== null) {
    return cachedCareerShifts;
  }

  const all: ShiftDefinition[] = [...CLUB_1_HANDCRAFTED];

  // Club 1 shifts 11 & 12
  for (let s = 11; s <= 12; s++) {
    const id = `club1-${String(s).padStart(2, '0')}`;
    all.push(
      generateProceduralShift({
        id,
        clubIndex: 1,
        shiftInClub: s,
        seed: fnv1a32(`bounce:career:${id}`),
      }),
    );
  }

  // Clubs 2..6 (12 shifts each = 60 shifts)
  for (const meta of CLUB_META) {
    if (meta.clubIndex === 1) continue;
    for (let s = 1; s <= meta.shiftCount; s++) {
      const id = `club${meta.clubIndex}-${String(s).padStart(2, '0')}`;
      all.push(
        generateProceduralShift({
          id,
          clubIndex: meta.clubIndex,
          shiftInClub: s,
          seed: fnv1a32(`bounce:career:${id}`),
        }),
      );
    }
  }

  cachedCareerShifts = all;
  return cachedCareerShifts;
}

export function generateOvertimeWave(waveIndex: number, runSeed: number): ShiftDefinition {
  const clubIndex = Math.min(6, 2 + Math.floor(waveIndex / 2));
  const id = `overtime-w${waveIndex + 1}`;
  return generateProceduralShift({
    id,
    clubIndex,
    shiftInClub: (waveIndex % 12) + 1,
    seed: fnv1a32(`bounce:overtime:${runSeed}:${waveIndex}`),
    guestCount: BALANCE.scoring.overtimeWaveSize,
    forceDailyMix: true,
  });
}
