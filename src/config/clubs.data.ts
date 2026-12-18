import type { GuestEntity, GuestTraits, RuleInstruction, ShiftDefinition } from '../core/types';

export interface ClubMeta {
  readonly clubIndex: number;
  readonly id: string;
  readonly shiftCount: number;
  readonly accentColor: string;
}

export const CLUB_META: readonly ClubMeta[] = [
  { clubIndex: 1, id: 'neon-alley', shiftCount: 12, accentColor: '#ff2e93' },
  { clubIndex: 2, id: 'velvet-bass', shiftCount: 12, accentColor: '#38bdf8' },
  { clubIndex: 3, id: 'disco-orbit', shiftCount: 12, accentColor: '#facc15' },
  { clubIndex: 4, id: 'rooftop-vip', shiftCount: 12, accentColor: '#c084fc' },
  { clubIndex: 5, id: 'cyber-cellar', shiftCount: 12, accentColor: '#00f5d4' },
  { clubIndex: 6, id: 'grand-afterhour', shiftCount: 12, accentColor: '#fb7185' },
];

function g(
  shiftId: string,
  indexInShift: number,
  traits: GuestTraits,
  patienceDurationMs = 4600,
  onboardingHint?: 'LEFT' | 'RIGHT' | 'UP',
): GuestEntity {
  return {
    id: `${shiftId}-g${indexInShift}`,
    indexInShift,
    traits,
    patienceDurationMs,
    onboardingHint,
  };
}

function makeShift(
  id: string,
  shiftInClub: number,
  guests: readonly GuestEntity[],
  ruleTimeline: readonly RuleInstruction[],
  isBoss = false,
): ShiftDefinition {
  return {
    id,
    schemaVersion: 1,
    clubIndex: 1,
    shiftInClub,
    seed: shiftInClub * 101,
    guests,
    ruleTimeline,
    isBoss,
  };
}

export const CLUB_1_HANDCRAFTED: readonly ShiftDefinition[] = [
  // Shift 1: Wordless 5s Onboarding (No Coffee!)
  makeShift(
    'club1-01',
    1,
    [
      g('club1-01', 0, { body: 'ROUND', headwear: 'NONE', eyewear: 'NONE', prop: 'NONE', accentHue: 185 }, 5400, 'RIGHT'),
      g('club1-01', 1, { body: 'TALL', headwear: 'NONE', eyewear: 'NONE', prop: 'COFFEE', accentHue: 35 }, 5400, 'LEFT'),
      g('club1-01', 2, { body: 'CAT', headwear: 'BEANIE', eyewear: 'NONE', prop: 'NONE', accentHue: 290 }, 5200),
      g('club1-01', 3, { body: 'BULKY', headwear: 'NONE', eyewear: 'SHADES', prop: 'COFFEE', accentHue: 210 }, 5000),
      g('club1-01', 4, { body: 'ROUND', headwear: 'TOP_HAT', eyewear: 'NONE', prop: 'BALLOON', accentHue: 140 }, 4800),
      g('club1-01', 5, { body: 'TALL', headwear: 'NONE', eyewear: 'NONE', prop: 'COFFEE', accentHue: 50 }, 4800),
      g('club1-01', 6, { body: 'CAT', headwear: 'NONE', eyewear: 'SHADES', prop: 'NONE', accentHue: 320 }, 4600),
      g('club1-01', 7, { body: 'BULKY', headwear: 'BEANIE', eyewear: 'NONE', prop: 'COFFEE', accentHue: 170 }, 4600),
    ],
    [{ id: 'r1-1', atGuestIndex: 0, type: 'BAN_TRAIT', targetTrait: 'prop:COFFEE' }],
  ),
  // Shift 2: Single Ban (Horns)
  makeShift(
    'club1-02',
    2,
    [
      g('club1-02', 0, { body: 'ROUND', headwear: 'HORNS', eyewear: 'NONE', prop: 'NONE', accentHue: 350 }, 4800),
      g('club1-02', 1, { body: 'CAT', headwear: 'NONE', eyewear: 'SHADES', prop: 'COFFEE', accentHue: 195 }, 4800),
      g('club1-02', 2, { body: 'TALL', headwear: 'HORNS', eyewear: 'NONE', prop: 'BALLOON', accentHue: 15 }, 4600),
      g('club1-02', 3, { body: 'BULKY', headwear: 'BEANIE', eyewear: 'NONE', prop: 'NONE', accentHue: 120 }, 4600),
      g('club1-02', 4, { body: 'ROUND', headwear: 'NONE', eyewear: 'MONOCLE', prop: 'NONE', accentHue: 255 }, 4500),
      g('club1-02', 5, { body: 'CAT', headwear: 'HORNS', eyewear: 'SHADES', prop: 'NONE', accentHue: 340 }, 4500),
      g('club1-02', 6, { body: 'TALL', headwear: 'TOP_HAT', eyewear: 'NONE', prop: 'BOOMBOX', accentHue: 205 }, 4400),
      g('club1-02', 7, { body: 'BULKY', headwear: 'HORNS', eyewear: 'NONE', prop: 'COFFEE', accentHue: 10 }, 4400),
      g('club1-02', 8, { body: 'ROUND', headwear: 'NONE', eyewear: 'NONE', prop: 'BALLOON', accentHue: 295 }, 4300),
      g('club1-02', 9, { body: 'CAT', headwear: 'NONE', eyewear: 'NONE', prop: 'NONE', accentHue: 165 }, 4300),
    ],
    [{ id: 'r2-1', atGuestIndex: 0, type: 'BAN_TRAIT', targetTrait: 'head:HORNS' }],
  ),
  // Shift 3: First REPLACE_RULE (Inhibitory Control!)
  makeShift(
    'club1-03',
    3,
    [
      g('club1-03', 0, { body: 'ROUND', headwear: 'NONE', eyewear: 'NONE', prop: 'BOOMBOX', accentHue: 200 }, 4600),
      g('club1-03', 1, { body: 'TALL', headwear: 'BEANIE', eyewear: 'NONE', prop: 'NONE', accentHue: 150 }, 4600),
      g('club1-03', 2, { body: 'BULKY', headwear: 'NONE', eyewear: 'SHADES', prop: 'BOOMBOX', accentHue: 30 }, 4500),
      g('club1-03', 3, { body: 'CAT', headwear: 'NONE', eyewear: 'NONE', prop: 'SKATEBOARD', accentHue: 280 }, 4500),
      // Rule swaps at index 4: Boombox is now OK, Skateboard is banned!
      g('club1-03', 4, { body: 'ROUND', headwear: 'NONE', eyewear: 'NONE', prop: 'BOOMBOX', accentHue: 190 }, 4600),
      g('club1-03', 5, { body: 'TALL', headwear: 'NONE', eyewear: 'NONE', prop: 'SKATEBOARD', accentHue: 120 }, 4500),
      g('club1-03', 6, { body: 'CAT', headwear: 'TOP_HAT', eyewear: 'NONE', prop: 'BOOMBOX', accentHue: 210 }, 4400),
      g('club1-03', 7, { body: 'BULKY', headwear: 'NONE', eyewear: 'MONOCLE', prop: 'SKATEBOARD', accentHue: 40 }, 4400),
      g('club1-03', 8, { body: 'ROUND', headwear: 'BEANIE', eyewear: 'NONE', prop: 'NONE', accentHue: 310 }, 4300),
      g('club1-03', 9, { body: 'TALL', headwear: 'NONE', eyewear: 'SHADES', prop: 'SKATEBOARD', accentHue: 90 }, 4300),
    ],
    [
      { id: 'r3-1', atGuestIndex: 0, type: 'BAN_TRAIT', targetTrait: 'prop:BOOMBOX' },
      {
        id: 'r3-2',
        atGuestIndex: 4,
        type: 'REPLACE_RULE',
        replaceOldTrait: 'prop:BOOMBOX',
        targetTrait: 'prop:SKATEBOARD',
      },
    ],
  ),
  // Shift 4: Sawtooth VIP Breather (Introduces VIP_CUE_TRAIT)
  makeShift(
    'club1-04',
    4,
    [
      g('club1-04', 0, { body: 'CAT', headwear: 'NONE', eyewear: 'NONE', prop: 'NONE', accentHue: 180 }, 4600),
      g('club1-04', 1, { body: 'ROUND', headwear: 'NONE', eyewear: 'STAR_GLASSES', prop: 'NONE', accentHue: 320 }, 4800, 'UP'),
      g('club1-04', 2, { body: 'TALL', headwear: 'NONE', eyewear: 'NONE', prop: 'BALLOON', accentHue: 45 }, 4600),
      g('club1-04', 3, { body: 'BULKY', headwear: 'NONE', eyewear: 'SHADES', prop: 'COFFEE', accentHue: 220 }, 4600),
      g('club1-04', 4, { body: 'CAT', headwear: 'CROWN', eyewear: 'STAR_GLASSES', prop: 'NONE', accentHue: 300 }, 4600),
      g('club1-04', 5, { body: 'ROUND', headwear: 'NONE', eyewear: 'NONE', prop: 'NONE', accentHue: 110 }, 4500),
      g('club1-04', 6, { body: 'TALL', headwear: 'TOP_HAT', eyewear: 'NONE', prop: 'NONE', accentHue: 260 }, 4500),
      g('club1-04', 7, { body: 'BULKY', headwear: 'NONE', eyewear: 'STAR_GLASSES', prop: 'VIP_PASS', accentHue: 50 }, 4500),
      g('club1-04', 8, { body: 'CAT', headwear: 'NONE', eyewear: 'NONE', prop: 'NONE', accentHue: 140 }, 4400),
      g('club1-04', 9, { body: 'ROUND', headwear: 'NONE', eyewear: 'NONE', prop: 'COFFEE', accentHue: 25 }, 4400),
    ],
    [
      { id: 'r4-1', atGuestIndex: 0, type: 'BAN_TRAIT', targetTrait: 'prop:COFFEE' },
      { id: 'r4-2', atGuestIndex: 0, type: 'VIP_CUE_TRAIT', targetTrait: 'eye:STAR_GLASSES' },
      { id: 'r4-3', atGuestIndex: 4, type: 'VIP_CUE_TRAIT', targetTrait: 'eye:STAR_GLASSES' },
      { id: 'r4-4', atGuestIndex: 7, type: 'VIP_CUE_TRAIT', targetTrait: 'eye:STAR_GLASSES' },
    ],
  ),
  // Shift 5: Count-Based Prospective Memory (VIP_NTH_GUEST)
  makeShift(
    'club1-05',
    5,
    [
      g('club1-05', 0, { body: 'ROUND', headwear: 'BEANIE', eyewear: 'NONE', prop: 'NONE', accentHue: 200 }, 4600),
      g('club1-05', 1, { body: 'TALL', headwear: 'NONE', eyewear: 'NONE', prop: 'BALLOON', accentHue: 350 }, 4600),
      g('club1-05', 2, { body: 'CAT', headwear: 'NONE', eyewear: 'SHADES', prop: 'NONE', accentHue: 270 }, 4600),
      g('club1-05', 3, { body: 'BULKY', headwear: 'TOP_HAT', eyewear: 'NONE', prop: 'NONE', accentHue: 40 }, 4600), // 4th guest => VIP!
      g('club1-05', 4, { body: 'ROUND', headwear: 'NONE', eyewear: 'NONE', prop: 'BALLOON', accentHue: 15 }, 4400),
      g('club1-05', 5, { body: 'CAT', headwear: 'CROWN', eyewear: 'MONOCLE', prop: 'NONE', accentHue: 185 }, 4400),
      g('club1-05', 6, { body: 'TALL', headwear: 'NONE', eyewear: 'SHADES', prop: 'NONE', accentHue: 225 }, 4400),
      g('club1-05', 7, { body: 'BULKY', headwear: 'NONE', eyewear: 'NONE', prop: 'NONE', accentHue: 95 }, 4400), // 3rd from idx 5 => VIP!
      g('club1-05', 8, { body: 'ROUND', headwear: 'NONE', eyewear: 'NONE', prop: 'BALLOON', accentHue: 330 }, 4300),
      g('club1-05', 9, { body: 'CAT', headwear: 'BEANIE', eyewear: 'NONE', prop: 'NONE', accentHue: 130 }, 4300),
    ],
    [
      { id: 'r5-1', atGuestIndex: 0, type: 'BAN_TRAIT', targetTrait: 'prop:BALLOON' },
      { id: 'r5-2', atGuestIndex: 0, type: 'VIP_NTH_GUEST', countAhead: 4 },
      { id: 'r5-3', atGuestIndex: 5, type: 'VIP_NTH_GUEST', countAhead: 3 },
    ],
  ),
  // Shift 6: Mini-Boss (Double Ban + Replace + VIP)
  makeShift(
    'club1-06',
    6,
    [
      g('club1-06', 0, { body: 'ROUND', headwear: 'NONE', eyewear: 'SHADES', prop: 'NONE', accentHue: 210 }, 4400),
      g('club1-06', 1, { body: 'TALL', headwear: 'HORNS', eyewear: 'NONE', prop: 'NONE', accentHue: 350 }, 4400),
      g('club1-06', 2, { body: 'CAT', headwear: 'NONE', eyewear: 'NONE', prop: 'NONE', accentHue: 180 }, 4400),
      g('club1-06', 3, { body: 'BULKY', headwear: 'NONE', eyewear: 'STAR_GLASSES', prop: 'NONE', accentHue: 55 }, 4400),
      g('club1-06', 4, { body: 'ROUND', headwear: 'NONE', eyewear: 'SHADES', prop: 'COFFEE', accentHue: 30 }, 4300),
      g('club1-06', 5, { body: 'TALL', headwear: 'NONE', eyewear: 'NONE', prop: 'COFFEE', accentHue: 160 }, 4300),
      g('club1-06', 6, { body: 'CAT', headwear: 'HORNS', eyewear: 'NONE', prop: 'NONE', accentHue: 310 }, 4200),
      g('club1-06', 7, { body: 'BULKY', headwear: 'TOP_HAT', eyewear: 'NONE', prop: 'NONE', accentHue: 240 }, 4200),
      g('club1-06', 8, { body: 'ROUND', headwear: 'NONE', eyewear: 'NONE', prop: 'COFFEE', accentHue: 45 }, 4200),
      g('club1-06', 9, { body: 'CAT', headwear: 'NONE', eyewear: 'SHADES', prop: 'NONE', accentHue: 195 }, 4100),
      g('club1-06', 10, { body: 'TALL', headwear: 'NONE', eyewear: 'NONE', prop: 'NONE', accentHue: 110 }, 4100),
      g('club1-06', 11, { body: 'BULKY', headwear: 'NONE', eyewear: 'NONE', prop: 'COFFEE', accentHue: 20 }, 4100),
    ],
    [
      { id: 'r6-1', atGuestIndex: 0, type: 'BAN_TRAIT', targetTrait: 'eye:SHADES' },
      { id: 'r6-2', atGuestIndex: 1, type: 'BAN_TRAIT', targetTrait: 'head:HORNS' },
      { id: 'r6-3', atGuestIndex: 2, type: 'VIP_CUE_TRAIT', targetTrait: 'eye:STAR_GLASSES' },
      { id: 'r6-4', atGuestIndex: 5, type: 'REPLACE_RULE', replaceOldTrait: 'eye:SHADES', targetTrait: 'prop:COFFEE' },
    ],
    true,
  ),
  // Shift 7: Safe-Pass Exception Intro (Coffee banned EXCEPT VIP_PASS!)
  makeShift(
    'club1-07',
    7,
    [
      g('club1-07', 0, { body: 'ROUND', headwear: 'NONE', eyewear: 'NONE', prop: 'COFFEE', accentHue: 30 }, 4500),
      g('club1-07', 1, { body: 'CAT', headwear: 'TOP_HAT', eyewear: 'NONE', prop: 'VIP_PASS', accentHue: 50 }, 4500),
      g('club1-07', 2, { body: 'TALL', headwear: 'NONE', eyewear: 'VR_VISOR', prop: 'NONE', accentHue: 185 }, 4400),
      g('club1-07', 3, { body: 'BULKY', headwear: 'BEANIE', eyewear: 'NONE', prop: 'COFFEE', accentHue: 210 }, 4400),
      g('club1-07', 4, { body: 'ROUND', headwear: 'CROWN', eyewear: 'NONE', prop: 'NONE', accentHue: 290 }, 4300),
      g('club1-07', 5, { body: 'CAT', headwear: 'NONE', eyewear: 'NONE', prop: 'VIP_PASS', accentHue: 55 }, 4300),
      g('club1-07', 6, { body: 'TALL', headwear: 'NONE', eyewear: 'NONE', prop: 'COFFEE', accentHue: 25 }, 4200),
      g('club1-07', 7, { body: 'BULKY', headwear: 'NONE', eyewear: 'MONOCLE', prop: 'NONE', accentHue: 130 }, 4200),
      g('club1-07', 8, { body: 'ROUND', headwear: 'NONE', eyewear: 'NONE', prop: 'VIP_PASS', accentHue: 45 }, 4200),
      g('club1-07', 9, { body: 'CAT', headwear: 'NONE', eyewear: 'NONE', prop: 'COFFEE', accentHue: 15 }, 4200),
    ],
    [
      { id: 'r7-1', atGuestIndex: 0, type: 'BAN_TRAIT', targetTrait: 'prop:COFFEE' },
      { id: 'r7-2', atGuestIndex: 1, type: 'SAFE_PASS_EXCEPTION', exceptionTrait: 'prop:VIP_PASS' },
      { id: 'r7-3', atGuestIndex: 3, type: 'VIP_NTH_GUEST', countAhead: 3 },
    ],
  ),
  // Shift 8: Sawtooth Breather (Crown & Shades VIP Rush)
  makeShift(
    'club1-08',
    8,
    [
      g('club1-08', 0, { body: 'ROUND', headwear: 'NONE', eyewear: 'NONE', prop: 'NONE', accentHue: 200 }, 4400),
      g('club1-08', 1, { body: 'CAT', headwear: 'CROWN', eyewear: 'NONE', prop: 'NONE', accentHue: 50 }, 4400),
      g('club1-08', 2, { body: 'TALL', headwear: 'NONE', eyewear: 'NONE', prop: 'SKATEBOARD', accentHue: 140 }, 4400),
      g('club1-08', 3, { body: 'BULKY', headwear: 'NONE', eyewear: 'NONE', prop: 'NONE', accentHue: 260 }, 4300),
      g('club1-08', 4, { body: 'ROUND', headwear: 'CROWN', eyewear: 'MONOCLE', prop: 'NONE', accentHue: 45 }, 4300),
      g('club1-08', 5, { body: 'CAT', headwear: 'NONE', eyewear: 'NONE', prop: 'SKATEBOARD', accentHue: 320 }, 4300),
      g('club1-08', 6, { body: 'TALL', headwear: 'NONE', eyewear: 'NONE', prop: 'BALLOON', accentHue: 175 }, 4200),
      g('club1-08', 7, { body: 'BULKY', headwear: 'CROWN', eyewear: 'NONE', prop: 'NONE', accentHue: 55 }, 4200),
      g('club1-08', 8, { body: 'ROUND', headwear: 'BEANIE', eyewear: 'NONE', prop: 'NONE', accentHue: 220 }, 4200),
      g('club1-08', 9, { body: 'CAT', headwear: 'NONE', eyewear: 'NONE', prop: 'SKATEBOARD', accentHue: 10 }, 4200),
    ],
    [
      { id: 'r8-1', atGuestIndex: 0, type: 'BAN_TRAIT', targetTrait: 'prop:SKATEBOARD' },
      { id: 'r8-2', atGuestIndex: 0, type: 'VIP_CUE_TRAIT', targetTrait: 'head:CROWN' },
      { id: 'r8-3', atGuestIndex: 3, type: 'VIP_CUE_TRAIT', targetTrait: 'head:CROWN' },
      { id: 'r8-4', atGuestIndex: 6, type: 'VIP_CUE_TRAIT', targetTrait: 'head:CROWN' },
    ],
  ),
  // Shift 9: Double Rule Swap
  makeShift(
    'club1-09',
    9,
    [
      g('club1-09', 0, { body: 'TALL', headwear: 'BEANIE', eyewear: 'NONE', prop: 'NONE', accentHue: 190 }, 4200),
      g('club1-09', 1, { body: 'ROUND', headwear: 'NONE', eyewear: 'VR_VISOR', prop: 'NONE', accentHue: 175 }, 4200),
      g('club1-09', 2, { body: 'CAT', headwear: 'NONE', eyewear: 'NONE', prop: 'BOOMBOX', accentHue: 35 }, 4200),
      g('club1-09', 3, { body: 'BULKY', headwear: 'BEANIE', eyewear: 'NONE', prop: 'NONE', accentHue: 220 }, 4100),
      g('club1-09', 4, { body: 'ROUND', headwear: 'NONE', eyewear: 'VR_VISOR', prop: 'NONE', accentHue: 165 }, 4100),
      g('club1-09', 5, { body: 'TALL', headwear: 'BEANIE', eyewear: 'NONE', prop: 'NONE', accentHue: 300 }, 4100),
      g('club1-09', 6, { body: 'CAT', headwear: 'NONE', eyewear: 'NONE', prop: 'BOOMBOX', accentHue: 55 }, 4000),
      g('club1-09', 7, { body: 'BULKY', headwear: 'NONE', eyewear: 'VR_VISOR', prop: 'NONE', accentHue: 170 }, 4000),
      g('club1-09', 8, { body: 'ROUND', headwear: 'TOP_HAT', eyewear: 'NONE', prop: 'BOOMBOX', accentHue: 280 }, 4000),
      g('club1-09', 9, { body: 'TALL', headwear: 'NONE', eyewear: 'NONE', prop: 'NONE', accentHue: 120 }, 4000),
      g('club1-09', 10, { body: 'CAT', headwear: 'NONE', eyewear: 'VR_VISOR', prop: 'NONE', accentHue: 185 }, 4000),
      g('club1-09', 11, { body: 'BULKY', headwear: 'NONE', eyewear: 'NONE', prop: 'BOOMBOX', accentHue: 25 }, 4000),
    ],
    [
      { id: 'r9-1', atGuestIndex: 0, type: 'BAN_TRAIT', targetTrait: 'head:BEANIE' },
      { id: 'r9-2', atGuestIndex: 3, type: 'REPLACE_RULE', replaceOldTrait: 'head:BEANIE', targetTrait: 'eye:VR_VISOR' },
      { id: 'r9-3', atGuestIndex: 7, type: 'REPLACE_RULE', replaceOldTrait: 'eye:VR_VISOR', targetTrait: 'prop:BOOMBOX' },
    ],
  ),
  // Shift 10: Club 1 Milestone Shift (Unlocks Overtime Mode!)
  makeShift(
    'club1-10',
    10,
    [
      g('club1-10', 0, { body: 'ROUND', headwear: 'HORNS', eyewear: 'NONE', prop: 'NONE', accentHue: 350 }, 4100),
      g('club1-10', 1, { body: 'CAT', headwear: 'NONE', eyewear: 'NONE', prop: 'COFFEE', accentHue: 30 }, 4100),
      g('club1-10', 2, { body: 'TALL', headwear: 'NONE', eyewear: 'STAR_GLASSES', prop: 'NONE', accentHue: 310 }, 4100),
      g('club1-10', 3, { body: 'BULKY', headwear: 'NONE', eyewear: 'NONE', prop: 'NONE', accentHue: 200 }, 4000),
      g('club1-10', 4, { body: 'ROUND', headwear: 'HORNS', eyewear: 'NONE', prop: 'NONE', accentHue: 15 }, 4000),
      g('club1-10', 5, { body: 'CAT', headwear: 'NONE', eyewear: 'NONE', prop: 'BALLOON', accentHue: 340 }, 4000),
      g('club1-10', 6, { body: 'TALL', headwear: 'NONE', eyewear: 'NONE', prop: 'COFFEE', accentHue: 45 }, 4000),
      g('club1-10', 7, { body: 'BULKY', headwear: 'TOP_HAT', eyewear: 'NONE', prop: 'NONE', accentHue: 265 }, 3900),
      g('club1-10', 8, { body: 'ROUND', headwear: 'NONE', eyewear: 'NONE', prop: 'BALLOON', accentHue: 175 }, 3900),
      g('club1-10', 9, { body: 'CAT', headwear: 'NONE', eyewear: 'NONE', prop: 'NONE', accentHue: 130 }, 3900),
      g('club1-10', 10, { body: 'TALL', headwear: 'HORNS', eyewear: 'NONE', prop: 'NONE', accentHue: 5 }, 3900),
      g('club1-10', 11, { body: 'BULKY', headwear: 'NONE', eyewear: 'NONE', prop: 'NONE', accentHue: 215 }, 3900),
    ],
    [
      { id: 'r10-1', atGuestIndex: 0, type: 'BAN_TRAIT', targetTrait: 'head:HORNS' },
      { id: 'r10-2', atGuestIndex: 0, type: 'VIP_CUE_TRAIT', targetTrait: 'eye:STAR_GLASSES' },
      { id: 'r10-3', atGuestIndex: 4, type: 'REPLACE_RULE', replaceOldTrait: 'head:HORNS', targetTrait: 'prop:BALLOON' },
      { id: 'r10-4', atGuestIndex: 7, type: 'VIP_NTH_GUEST', countAhead: 3 },
    ],
    true,
  ),
];
