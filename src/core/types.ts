export type BodyShape = 'ROUND' | 'BULKY' | 'TALL' | 'CAT';
export type HeadwearTrait = 'NONE' | 'CROWN' | 'TOP_HAT' | 'BEANIE' | 'HORNS';
export type EyewearTrait = 'NONE' | 'SHADES' | 'MONOCLE' | 'STAR_GLASSES' | 'VR_VISOR';
export type PropTrait = 'NONE' | 'COFFEE' | 'BOOMBOX' | 'BALLOON' | 'SKATEBOARD' | 'VIP_PASS';

export type TraitId =
  | `head:${Exclude<HeadwearTrait, 'NONE'>}`
  | `eye:${Exclude<EyewearTrait, 'NONE'>}`
  | `prop:${Exclude<PropTrait, 'NONE'>}`
  | `body:${BodyShape}`;

export type SwipeDirection = 'LEFT' | 'RIGHT' | 'UP';

export type DisasterType =
  | 'DJ_SPILL'
  | 'SPEAKER_BLOWOUT'
  | 'BALLOON_POP'
  | 'ROYAL_TANTRUM'
  | 'VIP_SNUB';

export interface GuestTraits {
  readonly body: BodyShape;
  readonly headwear: HeadwearTrait;
  readonly eyewear: EyewearTrait;
  readonly prop: PropTrait;
  readonly accentHue: number;
}

export interface GuestEntity {
  readonly id: string;
  readonly indexInShift: number;
  readonly traits: GuestTraits;
  readonly patienceDurationMs: number;
  readonly onboardingHint?: SwipeDirection;
}

export type RuleEventType =
  | 'BAN_TRAIT'
  | 'REPLACE_RULE'
  | 'VIP_NTH_GUEST'
  | 'VIP_CUE_TRAIT'
  | 'SAFE_PASS_EXCEPTION';

export interface RuleInstruction {
  readonly id: string;
  readonly atGuestIndex: number;
  readonly type: RuleEventType;
  readonly targetTrait?: TraitId;
  readonly replaceOldTrait?: TraitId;
  readonly countAhead?: number;
  readonly exceptionTrait?: TraitId;
}

export interface ActiveRuleState {
  readonly bannedTraits: readonly TraitId[];
  readonly safePassTrait: TraitId | null;
  readonly vipCueTrait: TraitId | null;
  readonly vipCountdown: number | null;
}

export interface ShiftDefinition {
  readonly id: string;
  readonly schemaVersion: 1;
  readonly clubIndex: number;
  readonly shiftInClub: number;
  readonly seed: number;
  readonly guests: readonly GuestEntity[];
  readonly ruleTimeline: readonly RuleInstruction[];
  readonly isBoss?: boolean;
}

export type ShiftState =
  | 'MENU'
  | 'READY'
  | 'RULE_ANNOUNCE'
  | 'QUEUE_ACTIVE'
  | 'FLASHBACK_FEEDBACK'
  | 'PAUSED'
  | 'WAVE_CHOICE'
  | 'SHIFT_CLEAR'
  | 'SHIFT_FIRED';

export type PlayMode = 'CAREER' | 'DAILY' | 'OVERTIME' | 'CHALLENGE';

export interface DecisionOutcome {
  readonly guestId: string;
  readonly action: SwipeDirection | 'TIMEOUT';
  readonly expectedAction: SwipeDirection;
  readonly correct: boolean;
  readonly tipsEarned: number;
  readonly reactionMs: number;
  readonly violatedRule?: RuleEventType;
  readonly culpritTrait?: TraitId;
  readonly disaster: DisasterType;
}

export interface ShiftResult {
  readonly cleared: boolean;
  readonly mode: PlayMode;
  readonly shiftId: string;
  readonly totalTips: number;
  readonly correctCount: number;
  readonly mistakeCount: number;
  readonly maxCombo: number;
  readonly stars: 0 | 1 | 2 | 3;
  readonly perfectShift: boolean;
  readonly lastDisaster?: DisasterType;
  readonly lastCulpritTrait?: TraitId;
  readonly lastViolatedRule?: RuleEventType;
}

export interface ShiftRecord {
  readonly bestTips: number;
  readonly stars: 0 | 1 | 2 | 3;
  readonly perfect: boolean;
  readonly attempts: number;
}

export interface DailyState {
  readonly lastPlayedUtcDate: string | null;
  readonly completedUtcDates: readonly string[];
  readonly currentStreak: number;
  readonly bestStreak: number;
  readonly streakShields: number;
  readonly maxObservedUtcMs: number;
}

export interface SaveDataV1 {
  readonly playerId: string;
  readonly settings: {
    readonly language: 'fa' | 'en';
    readonly sfxEnabled: boolean;
    readonly musicEnabled: boolean;
    readonly hapticsEnabled: boolean;
    readonly reducedMotion: boolean;
    readonly highContrastColorblind: boolean;
    readonly analyticsConsent: boolean;
  };
  readonly progression: {
    readonly highestUnlockedShiftIndex: number;
    readonly totalTips: number;
    readonly tipsBalance: number;
    readonly xp: number;
    readonly shiftRecords: Record<string, ShiftRecord>;
    readonly overtimeBestWaves: number;
    readonly overtimeBestTips: number;
  };
  readonly daily: DailyState;
  readonly cosmetics: {
    readonly unlockedIds: readonly string[];
    readonly equippedRopeId: string;
    readonly equippedStampId: string;
    readonly equippedTrailId: string;
    readonly equippedThemeId: string;
  };
  readonly achievements: Record<string, number>;
  readonly stats: {
    readonly totalShifts: number;
    readonly totalShiftsCleared: number;
    readonly totalGuestsSorted: number;
    readonly totalVipSorted: number;
    readonly totalBounced: number;
    readonly bestFeverCombo: number;
    readonly dailyCompletions: number;
  };
  readonly syncMeta: {
    readonly revision: number;
    readonly lastSyncedRevision: number;
    readonly lastSyncedAtUtc: number | null;
  };
}

export interface SaveEnvelope {
  readonly schemaVersion: 1;
  readonly checksum: string;
  readonly savedAtUtc: number;
  readonly payload: SaveDataV1;
}

export interface AchievementDefinition {
  readonly id: string;
  readonly rewardTips: number;
}

export interface ShiftGoal {
  readonly id: string;
  readonly type: 'SORT_GUESTS' | 'VIP_COUNT' | 'COMBO_REACH' | 'PERFECT_SHIFT';
  readonly target: number;
  readonly progress: number;
  readonly rewardTips: number;
  readonly claimed: boolean;
}

export type CosmeticCategory = 'ROPE' | 'STAMP' | 'TRAIL' | 'THEME';

export interface CosmeticItem {
  readonly id: string;
  readonly category: CosmeticCategory;
  readonly priceTips: number;
  readonly primaryColor: string;
  readonly secondaryColor: string;
  readonly bgTop?: string;
  readonly bgBottom?: string;
}

export interface MasteryRankInfo {
  readonly level: number;
  readonly title: string;
  readonly currentXp: number;
  readonly nextLevelXp: number;
  readonly progress: number;
}

export interface ChallengeParams {
  readonly mode: 'daily' | 'career';
  readonly date?: string;
  readonly shiftIndex?: number;
  readonly targetTips: number;
  readonly targetCombo: number;
}
