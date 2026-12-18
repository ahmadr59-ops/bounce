import type { ChallengeParams, DisasterType } from '../types';

export function buildChallengeQuery(params: ChallengeParams): string {
  const safeTips = Math.max(0, Math.min(999_999, Math.floor(params.targetTips)));
  const safeCombo = Math.max(0, Math.min(999, Math.floor(params.targetCombo)));
  const parts: string[] = [`mode=${params.mode}`];

  if (params.mode === 'daily' && params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)) {
    parts.push(`date=${params.date}`);
  }
  if (params.mode === 'career' && params.shiftIndex !== undefined) {
    const idx = Math.max(0, Math.min(71, Math.floor(params.shiftIndex)));
    parts.push(`shift=${idx}`);
  }
  parts.push(`target=${safeTips}`);
  parts.push(`combo=${safeCombo}`);
  return `?${parts.join('&')}`;
}

export function parseChallengeQuery(searchString: string): ChallengeParams | null {
  const clean = searchString.startsWith('?') ? searchString.slice(1) : searchString;
  if (clean.length === 0 || clean.length > 200) return null;

  const kv = new Map<string, string>();
  for (const pair of clean.split('&')) {
    const eq = pair.indexOf('=');
    if (eq <= 0) continue;
    kv.set(pair.slice(0, eq), pair.slice(eq + 1));
  }

  const mode = kv.get('mode');
  if (mode !== 'daily' && mode !== 'career') return null;

  const targetRaw = kv.get('target');
  const comboRaw = kv.get('combo') ?? '0';
  if (!targetRaw || !/^\d{1,6}$/.test(targetRaw) || !/^\d{1,3}$/.test(comboRaw)) {
    return null;
  }

  const targetTips = Number(targetRaw);
  const targetCombo = Number(comboRaw);

  if (mode === 'daily') {
    const date = kv.get('date');
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    return { mode: 'daily', date, targetTips, targetCombo };
  }

  const shiftRaw = kv.get('shift');
  if (!shiftRaw || !/^\d{1,2}$/.test(shiftRaw)) return null;
  const shiftIndex = Number(shiftRaw);
  if (shiftIndex < 0 || shiftIndex > 71) return null;
  return { mode: 'career', shiftIndex, targetTips, targetCombo };
}

export function selectTabloidHeadlineKey(
  cleared: boolean,
  perfect: boolean,
  disaster?: DisasterType,
): string {
  if (cleared) {
    return perfect ? 'tabloid.perfect' : 'tabloid.cleared';
  }
  switch (disaster) {
    case 'DJ_SPILL':
      return 'tabloid.disaster.DJ_SPILL';
    case 'SPEAKER_BLOWOUT':
      return 'tabloid.disaster.SPEAKER_BLOWOUT';
    case 'BALLOON_POP':
      return 'tabloid.disaster.BALLOON_POP';
    case 'ROYAL_TANTRUM':
      return 'tabloid.disaster.ROYAL_TANTRUM';
    case 'VIP_SNUB':
    default:
      return 'tabloid.disaster.VIP_SNUB';
  }
}
