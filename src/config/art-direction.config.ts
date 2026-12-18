export type ClubMotif =
  | 'arch_monolith'
  | 'bass_cathedral'
  | 'orbital_prism'
  | 'skyline_terrace'
  | 'cyber_vault'
  | 'grand_obelisk';

export type RopeMaterialStyle = 'plush_velvet' | 'gilded_chain' | 'cyber_conduit' | 'royal_tassel';
export type StampCrestStyle = 'obsidian_plate' | 'holo_bracket' | 'gilded_octagon';
export type TrailRenderStyle = 'glass_ribbon' | 'prism_confetti' | 'twin_laser';

export interface ClubAtmosphere {
  readonly clubIndex: number;
  readonly name: string;
  readonly motif: ClubMotif;
  readonly bgTop: string;
  readonly bgMid: string;
  readonly bgBottom: string;
  readonly facadeStone: string;
  readonly facadeShadow: string;
  readonly facadeRim: string;
  readonly floorTop: string;
  readonly floorBottom: string;
  readonly floorSeam: string;
  readonly keyLightColor: string;
  readonly rimAccent: string;
  readonly secondaryAccent: string;
  readonly moteColor: string;
}

export interface ThemeAtmosphereOverride {
  readonly bgTop: string;
  readonly bgMid: string;
  readonly bgBottom: string;
  readonly facadeStone: string;
  readonly facadeRim: string;
  readonly keyLightColor: string;
  readonly rimAccent: string;
  readonly secondaryAccent: string;
  readonly moteColor: string;
}

export const CLUB_ATMOSPHERES: Readonly<Record<number, ClubAtmosphere>> = {
  1: {
    clubIndex: 1,
    name: 'Neon Alley Monolith',
    motif: 'arch_monolith',
    bgTop: '#130b24',
    bgMid: '#0b0818',
    bgBottom: '#05040c',
    facadeStone: '#19122e',
    facadeShadow: '#0d091b',
    facadeRim: '#ff4d94',
    floorTop: '#110d22',
    floorBottom: '#070511',
    floorSeam: 'rgba(180, 160, 255, 0.08)',
    keyLightColor: 'rgba(56, 189, 248, 0.14)',
    rimAccent: '#ff2e93',
    secondaryAccent: '#14f1d9',
    moteColor: '#f9a8d4',
  },
  2: {
    clubIndex: 2,
    name: 'Velvet Bass Vault',
    motif: 'bass_cathedral',
    bgTop: '#071327',
    bgMid: '#050d1c',
    bgBottom: '#030711',
    facadeStone: '#0f1f3a',
    facadeShadow: '#081224',
    facadeRim: '#38bdf8',
    floorTop: '#0b162a',
    floorBottom: '#050a14',
    floorSeam: 'rgba(96, 185, 255, 0.09)',
    keyLightColor: 'rgba(56, 189, 248, 0.18)',
    rimAccent: '#38bdf8',
    secondaryAccent: '#ffd166',
    moteColor: '#bae6fd',
  },
  3: {
    clubIndex: 3,
    name: 'Disco Orbit Observatory',
    motif: 'orbital_prism',
    bgTop: '#191026',
    bgMid: '#100a19',
    bgBottom: '#07040d',
    facadeStone: '#241835',
    facadeShadow: '#130c1f',
    facadeRim: '#facc15',
    floorTop: '#171024',
    floorBottom: '#0a0612',
    floorSeam: 'rgba(250, 204, 21, 0.08)',
    keyLightColor: 'rgba(250, 204, 21, 0.14)',
    rimAccent: '#facc15',
    secondaryAccent: '#f472b6',
    moteColor: '#fde68a',
  },
  4: {
    clubIndex: 4,
    name: 'Rooftop VIP Terrace',
    motif: 'skyline_terrace',
    bgTop: '#170f2e',
    bgMid: '#0e091f',
    bgBottom: '#060410',
    facadeStone: '#211640',
    facadeShadow: '#110b24',
    facadeRim: '#c084fc',
    floorTop: '#150e2b',
    floorBottom: '#080513',
    floorSeam: 'rgba(192, 132, 252, 0.085)',
    keyLightColor: 'rgba(192, 132, 252, 0.16)',
    rimAccent: '#c084fc',
    secondaryAccent: '#38bdf8',
    moteColor: '#e9d5ff',
  },
  5: {
    clubIndex: 5,
    name: 'Cyber Cellar Reactor',
    motif: 'cyber_vault',
    bgTop: '#04181e',
    bgMid: '#031015',
    bgBottom: '#02070b',
    facadeStone: '#0a252d',
    facadeShadow: '#051419',
    facadeRim: '#00f5d4',
    floorTop: '#071b22',
    floorBottom: '#030c10',
    floorSeam: 'rgba(0, 245, 212, 0.09)',
    keyLightColor: 'rgba(0, 245, 212, 0.16)',
    rimAccent: '#00f5d4',
    secondaryAccent: '#38bdf8',
    moteColor: '#99f6e4',
  },
  6: {
    clubIndex: 6,
    name: 'Grand Afterhour Citadel',
    motif: 'grand_obelisk',
    bgTop: '#1d0a18',
    bgMid: '#120611',
    bgBottom: '#070308',
    facadeStone: '#291024',
    facadeShadow: '#150814',
    facadeRim: '#fb7185',
    floorTop: '#1b0b18',
    floorBottom: '#090409',
    floorSeam: 'rgba(251, 113, 133, 0.085)',
    keyLightColor: 'rgba(255, 209, 102, 0.14)',
    rimAccent: '#fb7185',
    secondaryAccent: '#ffd166',
    moteColor: '#fecdd3',
  },
};

export function getClubAtmosphere(clubIndex: number): ClubAtmosphere {
  return CLUB_ATMOSPHERES[clubIndex] ?? CLUB_ATMOSPHERES[1]!;
}

export const THEME_ATMOSPHERE_OVERRIDES: Readonly<Record<string, ThemeAtmosphereOverride>> = {
  theme_midnight_blue: {
    bgTop: '#081529',
    bgMid: '#050e1c',
    bgBottom: '#030812',
    facadeStone: '#0f223d',
    facadeRim: '#38bdf8',
    keyLightColor: 'rgba(56, 189, 248, 0.17)',
    rimAccent: '#38bdf8',
    secondaryAccent: '#ffd166',
    moteColor: '#bae6fd',
  },
  theme_sunset_disco: {
    bgTop: '#260d1c',
    bgMid: '#170812',
    bgBottom: '#0a0409',
    facadeStone: '#341326',
    facadeRim: '#fb7185',
    keyLightColor: 'rgba(250, 204, 21, 0.16)',
    rimAccent: '#fb7185',
    secondaryAccent: '#facc15',
    moteColor: '#fde68a',
  },
  theme_high_contrast: {
    bgTop: '#030406',
    bgMid: '#020203',
    bgBottom: '#000000',
    facadeStone: '#0b0e14',
    facadeRim: '#facc15',
    keyLightColor: 'rgba(255, 255, 255, 0.08)',
    rimAccent: '#facc15',
    secondaryAccent: '#38bdf8',
    moteColor: '#ffffff',
  },
};

export const ROPE_STYLE_MAP: Readonly<Record<string, RopeMaterialStyle>> = {
  rope_velvet: 'plush_velvet',
  rope_gold: 'gilded_chain',
  rope_cyber: 'cyber_conduit',
  rope_royal: 'royal_tassel',
};

export const STAMP_STYLE_MAP: Readonly<Record<string, StampCrestStyle>> = {
  stamp_classic: 'obsidian_plate',
  stamp_neon: 'holo_bracket',
  stamp_gold: 'gilded_octagon',
};

export const TRAIL_STYLE_MAP: Readonly<Record<string, TrailRenderStyle>> = {
  trail_spark: 'glass_ribbon',
  trail_confetti: 'prism_confetti',
  trail_laser: 'twin_laser',
};
