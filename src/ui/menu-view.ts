import { computeMasteryRank, countTotalCareerStars } from '../core/progression/career-engine';
import type { SaveDataV1 } from '../core/types';
import type { I18nManager } from '../i18n/i18n';
import { ICON_LOCK, ICON_SHIELD, ICON_STAR, ICON_STREAK, ICON_TIPS } from './icons';
import { localizeRankTitle } from './rank-labels';

export class MenuView {
  private readonly menuStats: HTMLElement;
  private readonly btnDaily: HTMLButtonElement;
  private readonly btnOvertime: HTMLButtonElement;

  constructor(root: ParentNode) {
    const req = <T extends Element>(sel: string): T => {
      const el = root.querySelector<T>(sel);
      if (!el) throw new Error(`Missing menu element: ${sel}`);
      return el;
    };
    this.menuStats = req('[data-menu-stats]');
    this.btnDaily = req<HTMLButtonElement>('[data-action="play-daily"]');
    this.btnOvertime = req<HTMLButtonElement>('[data-action="play-overtime"]');
  }

  public render(save: SaveDataV1, todayUtc: string, i18n: I18nManager): void {
    const rank = computeMasteryRank(save.progression.xp);
    const localizedTitle = localizeRankTitle(rank.title, i18n.getLocale());
    const stars = countTotalCareerStars(save);
    const dailyDone = save.daily.completedUtcDates.includes(todayUtc);
    const overtimeUnlocked = save.progression.highestUnlockedShiftIndex >= 10;

    this.menuStats.innerHTML = `
      <div class="stat-chip cyan">${i18n.t('menu.statsRank', { level: rank.level, title: localizedTitle })}</div>
      <div class="stat-chip">${ICON_STAR}<span>${i18n.formatNumber(stars)}</span></div>
      <div class="stat-chip gold">${ICON_TIPS}<span>${i18n.formatNumber(save.progression.tipsBalance)}</span></div>
      <div class="stat-chip rose">${ICON_STREAK}<span>${i18n.formatNumber(save.daily.currentStreak)}</span>${ICON_SHIELD}<span>${i18n.formatNumber(save.daily.streakShields)}</span></div>
    `;

    this.btnDaily.innerHTML = `${ICON_STAR}<span>${i18n.t(dailyDone ? 'menu.dailyDone' : 'menu.daily', {
      date: i18n.formatNumber(todayUtc),
    })}</span>`;

    this.btnOvertime.disabled = !overtimeUnlocked;
    const overtimeLabel = overtimeUnlocked
      ? i18n.t('menu.overtime', { best: save.progression.overtimeBestWaves })
      : i18n.t('menu.overtimeLocked', {
          progress: Math.min(10, save.progression.highestUnlockedShiftIndex),
        });
    this.btnOvertime.innerHTML = `${overtimeUnlocked ? ICON_STREAK : ICON_LOCK}<span>${overtimeLabel}</span>`;
  }
}
