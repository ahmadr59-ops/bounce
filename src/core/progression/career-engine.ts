import { COSMETICS } from '../../config/cosmetics.data';
import { createRng } from '../prng/mulberry32';
import type {
  MasteryRankInfo,
  PlayMode,
  SaveDataV1,
  ShiftGoal,
  ShiftResult,
} from '../types';

const RANK_TITLES: readonly string[] = [
  'Trainee',
  'Door Watch',
  'Rope Holder',
  'Ticket Checker',
  'Sidekick',
  'Line Boss',
  'Spotter',
  'Crowd Tamer',
  'Club Guard',
  'Velvet Pro',
  'VIP Gatekeeper',
  'Night Hawk',
  'Bass Warden',
  'Head Bouncer',
  'Midnight Ace',
  'Club Chief',
  'Neon Enforcer',
  'Afterhour King',
  'Shadow Marshal',
  'Velvet Legend',
];

export function computeMasteryRank(xp: number): MasteryRankInfo {
  const safeXp = Math.max(0, xp);
  let level = 1;
  let threshold = 0;
  let step = 1000;

  while (level < RANK_TITLES.length && safeXp >= threshold + step) {
    threshold += step;
    level += 1;
    step = Math.round(step * 1.18);
  }

  const nextLevelXp = level >= RANK_TITLES.length ? threshold : threshold + step;
  const span = Math.max(1, nextLevelXp - threshold);
  const progress = level >= RANK_TITLES.length ? 1 : (safeXp - threshold) / span;

  return {
    level,
    title: RANK_TITLES[level - 1] ?? 'Trainee',
    currentXp: safeXp,
    nextLevelXp,
    progress: Math.max(0, Math.min(1, progress)),
  };
}

export function createShiftGoals(seed: number): ShiftGoal[] {
  const rng = createRng(seed);
  const pool: readonly Omit<ShiftGoal, 'progress' | 'claimed'>[] = [
    { id: 'goal-sort', type: 'SORT_GUESTS', target: 25, rewardTips: 300 },
    { id: 'goal-vip', type: 'VIP_COUNT', target: 5, rewardTips: 350 },
    { id: 'goal-combo', type: 'COMBO_REACH', target: 8, rewardTips: 400 },
    { id: 'goal-perfect', type: 'PERFECT_SHIFT', target: 1, rewardTips: 500 },
  ];

  const chosen: ShiftGoal[] = [];
  const used = new Set<string>();
  while (chosen.length < 3) {
    const pick = rng.pick(pool);
    if (used.has(pick.id)) continue;
    used.add(pick.id);
    chosen.push({ ...pick, progress: 0, claimed: false });
  }
  return chosen;
}

export function updateShiftGoals(
  goals: readonly ShiftGoal[],
  result: ShiftResult,
  vipSortedInShift: number,
): { goals: ShiftGoal[]; bonusTips: number; newlyClaimed: ShiftGoal[] } {
  let bonusTips = 0;
  const newlyClaimed: ShiftGoal[] = [];

  const updated = goals.map((g) => {
    if (g.claimed) return g;
    let nextProgress = g.progress;
    if (g.type === 'SORT_GUESTS') {
      nextProgress = Math.min(g.target, g.progress + result.correctCount);
    } else if (g.type === 'VIP_COUNT') {
      nextProgress = Math.min(g.target, g.progress + vipSortedInShift);
    } else if (g.type === 'COMBO_REACH') {
      nextProgress = Math.max(g.progress, Math.min(g.target, result.maxCombo));
    } else if (g.type === 'PERFECT_SHIFT' && result.perfectShift) {
      nextProgress = Math.min(g.target, g.progress + 1);
    }

    if (nextProgress >= g.target) {
      bonusTips += g.rewardTips;
      const done: ShiftGoal = { ...g, progress: nextProgress, claimed: true };
      newlyClaimed.push(done);
      return done;
    }
    return { ...g, progress: nextProgress };
  });

  return { goals: updated, bonusTips, newlyClaimed };
}

export function countTotalCareerStars(save: SaveDataV1): number {
  let total = 0;
  for (const [id, rec] of Object.entries(save.progression.shiftRecords)) {
    if (id.startsWith('club')) {
      total += rec.stars;
    }
  }
  return total;
}

export function evaluateAchievements(
  save: SaveDataV1,
): { unlockedIds: string[]; bonusTips: number } {
  const existing = save.achievements;
  const newlyUnlocked: string[] = [];
  let bonusTips = 0;

  const grant = (id: string, reward: number, condition: boolean): void => {
    if (existing[id] !== undefined || !condition) return;
    newlyUnlocked.push(id);
    bonusTips += reward;
  };

  const customCosmetics = save.cosmetics.unlockedIds.filter(
    (id) =>
      id !== 'rope_velvet' &&
      id !== 'stamp_classic' &&
      id !== 'trail_spark' &&
      id !== 'theme_neon_alley' &&
      id !== 'theme_high_contrast',
  ).length;

  grant('first_shift', 250, save.stats.totalShiftsCleared >= 1);
  grant(
    'perfect_shift_1',
    400,
    Object.values(save.progression.shiftRecords).some((r) => r.perfect),
  );
  grant('fever_10', 350, save.stats.bestFeverCombo >= 10);
  grant('fever_20', 750, save.stats.bestFeverCombo >= 20);
  grant('bounce_50', 300, save.stats.totalBounced >= 50);
  grant('bounce_250', 800, save.stats.totalBounced >= 250);
  grant('vip_25', 400, save.stats.totalVipSorted >= 25);
  grant('vip_100', 900, save.stats.totalVipSorted >= 100);
  grant('club_1_clear', 600, save.progression.highestUnlockedShiftIndex >= 12);
  grant('club_2_clear', 800, save.progression.highestUnlockedShiftIndex >= 24);
  grant('club_3_clear', 1000, save.progression.highestUnlockedShiftIndex >= 36);
  grant('club_4_clear', 1200, save.progression.highestUnlockedShiftIndex >= 48);
  grant('club_5_clear', 1500, save.progression.highestUnlockedShiftIndex >= 60);
  grant('club_6_clear', 2500, save.progression.highestUnlockedShiftIndex >= 72);
  grant('daily_1', 450, save.stats.dailyCompletions >= 1);
  grant('daily_streak_5', 900, save.daily.bestStreak >= 5);
  grant('daily_streak_14', 2000, save.daily.bestStreak >= 14);
  grant('overtime_3', 600, save.progression.overtimeBestWaves >= 3);
  grant('overtime_8', 1600, save.progression.overtimeBestWaves >= 8);
  grant('locker_3', 500, customCosmetics >= 3);

  return { unlockedIds: newlyUnlocked, bonusTips };
}

export function applyShiftResultToSave(
  save: SaveDataV1,
  result: ShiftResult,
  careerShiftIndex: number,
  mode: PlayMode,
  vipSortedCount: number,
  bouncedCount: number,
  nowUtcMs: number,
): {
  nextSave: SaveDataV1;
  newlyUnlockedAchievements: string[];
  tipsEarnedTotal: number;
} {
  const prevRec = save.progression.shiftRecords[result.shiftId] ?? {
    bestTips: 0,
    stars: 0,
    perfect: false,
    attempts: 0,
  };

  const nextRec = {
    bestTips: Math.max(prevRec.bestTips, result.totalTips),
    stars: Math.max(prevRec.stars, result.stars) as 0 | 1 | 2 | 3,
    perfect: prevRec.perfect || result.perfectShift,
    attempts: prevRec.attempts + 1,
  };

  const nextUnlockedShiftIdx =
    result.cleared && mode === 'CAREER'
      ? Math.max(save.progression.highestUnlockedShiftIndex, careerShiftIndex + 1)
      : save.progression.highestUnlockedShiftIndex;

  const earnedTips = result.cleared ? result.totalTips : Math.round(result.totalTips * 0.25);
  const xpEarned = result.cleared ? Math.round(result.totalTips * 0.35) + 120 : 60;

  let draft: SaveDataV1 = {
    ...save,
    progression: {
      ...save.progression,
      highestUnlockedShiftIndex: nextUnlockedShiftIdx,
      totalTips: save.progression.totalTips + earnedTips,
      tipsBalance: save.progression.tipsBalance + earnedTips,
      xp: save.progression.xp + xpEarned,
      shiftRecords: {
        ...save.progression.shiftRecords,
        [result.shiftId]: nextRec,
      },
    },
    stats: {
      ...save.stats,
      totalShifts: save.stats.totalShifts + 1,
      totalShiftsCleared: save.stats.totalShiftsCleared + (result.cleared ? 1 : 0),
      totalGuestsSorted: save.stats.totalGuestsSorted + result.correctCount,
      totalVipSorted: save.stats.totalVipSorted + vipSortedCount,
      totalBounced: save.stats.totalBounced + bouncedCount,
      bestFeverCombo: Math.max(save.stats.bestFeverCombo, result.maxCombo),
    },
    syncMeta: {
      ...save.syncMeta,
      revision: save.syncMeta.revision + 1,
    },
  };

  const ach = evaluateAchievements(draft);
  if (ach.unlockedIds.length > 0) {
    const nextAch = { ...draft.achievements };
    for (const id of ach.unlockedIds) {
      nextAch[id] = nowUtcMs;
    }
    draft = {
      ...draft,
      progression: {
        ...draft.progression,
        tipsBalance: draft.progression.tipsBalance + ach.bonusTips,
      },
      achievements: nextAch,
    };
  }

  return {
    nextSave: draft,
    newlyUnlockedAchievements: ach.unlockedIds,
    tipsEarnedTotal: earnedTips + ach.bonusTips,
  };
}

export function purchaseOrEquipCosmetic(
  save: SaveDataV1,
  cosmeticId: string,
): { nextSave: SaveDataV1; success: boolean; reason?: string } {
  const item = COSMETICS.find((c) => c.id === cosmeticId);
  if (!item) {
    return { nextSave: save, success: false, reason: 'Item not found' };
  }

  const alreadyUnlocked = save.cosmetics.unlockedIds.includes(item.id);
  let tips = save.progression.tipsBalance;
  const unlockedIds = [...save.cosmetics.unlockedIds];

  if (!alreadyUnlocked) {
    if (tips < item.priceTips) {
      return { nextSave: save, success: false, reason: 'Not enough tips' };
    }
    tips -= item.priceTips;
    unlockedIds.push(item.id);
  }

  const nextCosmetics = {
    ...save.cosmetics,
    unlockedIds,
    equippedRopeId: item.category === 'ROPE' ? item.id : save.cosmetics.equippedRopeId,
    equippedStampId: item.category === 'STAMP' ? item.id : save.cosmetics.equippedStampId,
    equippedTrailId: item.category === 'TRAIL' ? item.id : save.cosmetics.equippedTrailId,
    equippedThemeId: item.category === 'THEME' ? item.id : save.cosmetics.equippedThemeId,
  };

  return {
    success: true,
    nextSave: {
      ...save,
      progression: {
        ...save.progression,
        tipsBalance: tips,
      },
      cosmetics: nextCosmetics,
      syncMeta: {
        ...save.syncMeta,
        revision: save.syncMeta.revision + 1,
      },
    },
  };
}
