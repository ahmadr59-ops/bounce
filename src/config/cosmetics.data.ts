import type { CosmeticItem } from '../core/types';

export const COSMETICS: readonly CosmeticItem[] = [
  // Velvet Ropes (4)
  { id: 'rope_velvet', category: 'ROPE', priceTips: 0, primaryColor: '#ff2e93', secondaryColor: '#ffd166' },
  { id: 'rope_gold', category: 'ROPE', priceTips: 600, primaryColor: '#ffd166', secondaryColor: '#fff3b0' },
  { id: 'rope_cyber', category: 'ROPE', priceTips: 1100, primaryColor: '#00f5d4', secondaryColor: '#38bdf8' },
  { id: 'rope_royal', category: 'ROPE', priceTips: 1800, primaryColor: '#c084fc', secondaryColor: '#f472b6' },

  // Stamps (3)
  { id: 'stamp_classic', category: 'STAMP', priceTips: 0, primaryColor: '#34d399', secondaryColor: '#ff3366' },
  { id: 'stamp_neon', category: 'STAMP', priceTips: 750, primaryColor: '#00f5d4', secondaryColor: '#ff2e93' },
  { id: 'stamp_gold', category: 'STAMP', priceTips: 1500, primaryColor: '#facc15', secondaryColor: '#f97316' },

  // Yeet Trails (3)
  { id: 'trail_spark', category: 'TRAIL', priceTips: 0, primaryColor: '#ff2e93', secondaryColor: '#38bdf8' },
  { id: 'trail_confetti', category: 'TRAIL', priceTips: 900, primaryColor: '#facc15', secondaryColor: '#c084fc' },
  { id: 'trail_laser', category: 'TRAIL', priceTips: 1600, primaryColor: '#00f5d4', secondaryColor: '#ffffff' },

  // Club Themes (4 — includes High Contrast Colorblind)
  { id: 'theme_neon_alley', category: 'THEME', priceTips: 0, primaryColor: '#ff2e93', secondaryColor: '#00f5d4', bgTop: '#160b2e', bgBottom: '#080612' },
  { id: 'theme_midnight_blue', category: 'THEME', priceTips: 800, primaryColor: '#38bdf8', secondaryColor: '#ffd166', bgTop: '#0a1930', bgBottom: '#050b16' },
  { id: 'theme_sunset_disco', category: 'THEME', priceTips: 1400, primaryColor: '#fb7185', secondaryColor: '#facc15', bgTop: '#2a0f1f', bgBottom: '#0d060c' },
  { id: 'theme_high_contrast', category: 'THEME', priceTips: 0, primaryColor: '#facc15', secondaryColor: '#38bdf8', bgTop: '#000000', bgBottom: '#050505' },
];

export function findCosmeticById(id: string): CosmeticItem | undefined {
  return COSMETICS.find((c) => c.id === id);
}
