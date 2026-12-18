import type { DisasterType, TraitId } from '../core/types';

export interface TraitMeta {
  readonly id: TraitId;
  readonly category: 'HEAD' | 'EYE' | 'PROP' | 'BODY';
  readonly symbol: string;
  readonly accentColor: string;
  readonly disaster: DisasterType;
}

export const TRAIT_LIST: readonly TraitMeta[] = [
  { id: 'prop:COFFEE', category: 'PROP', symbol: '☕', accentColor: '#f59e0b', disaster: 'DJ_SPILL' },
  { id: 'prop:BOOMBOX', category: 'PROP', symbol: '📻', accentColor: '#38bdf8', disaster: 'SPEAKER_BLOWOUT' },
  { id: 'prop:BALLOON', category: 'PROP', symbol: '🎈', accentColor: '#fb7185', disaster: 'BALLOON_POP' },
  { id: 'prop:SKATEBOARD', category: 'PROP', symbol: '🛹', accentColor: '#34d399', disaster: 'DJ_SPILL' },
  { id: 'prop:VIP_PASS', category: 'PROP', symbol: '🎫', accentColor: '#facc15', disaster: 'VIP_SNUB' },
  { id: 'head:HORNS', category: 'HEAD', symbol: '😈', accentColor: '#f43f5e', disaster: 'ROYAL_TANTRUM' },
  { id: 'head:CROWN', category: 'HEAD', symbol: '👑', accentColor: '#ffd166', disaster: 'ROYAL_TANTRUM' },
  { id: 'head:TOP_HAT', category: 'HEAD', symbol: '🎩', accentColor: '#c084fc', disaster: 'SPEAKER_BLOWOUT' },
  { id: 'head:BEANIE', category: 'HEAD', symbol: '🧶', accentColor: '#22d3ee', disaster: 'DJ_SPILL' },
  { id: 'eye:SHADES', category: 'EYE', symbol: '🕶️', accentColor: '#94a3b8', disaster: 'VIP_SNUB' },
  { id: 'eye:MONOCLE', category: 'EYE', symbol: '🧐', accentColor: '#fbbf24', disaster: 'ROYAL_TANTRUM' },
  { id: 'eye:STAR_GLASSES', category: 'EYE', symbol: '🤩', accentColor: '#f472b6', disaster: 'VIP_SNUB' },
  { id: 'eye:VR_VISOR', category: 'EYE', symbol: '🥽', accentColor: '#00f5d4', disaster: 'SPEAKER_BLOWOUT' },
];

export const BANNABLE_TRAITS: readonly TraitId[] = [
  'prop:COFFEE',
  'prop:BOOMBOX',
  'prop:BALLOON',
  'prop:SKATEBOARD',
  'head:HORNS',
  'head:CROWN',
  'head:TOP_HAT',
  'head:BEANIE',
  'eye:SHADES',
  'eye:MONOCLE',
  'eye:VR_VISOR',
];

export const VIP_CUE_TRAITS: readonly TraitId[] = [
  'eye:STAR_GLASSES',
  'head:CROWN',
  'eye:MONOCLE',
  'prop:VIP_PASS',
  'eye:VR_VISOR',
];

export function getTraitMeta(trait: TraitId): TraitMeta {
  return (
    TRAIT_LIST.find((t) => t.id === trait) ?? {
      id: trait,
      category: 'PROP',
      symbol: '★',
      accentColor: '#ffd166',
      disaster: 'VIP_SNUB',
    }
  );
}
