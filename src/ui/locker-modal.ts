import { ACHIEVEMENTS } from '../config/achievements.data';
import { COSMETICS } from '../config/cosmetics.data';
import { computeMasteryRank } from '../core/progression/career-engine';
import type { SaveDataV1, ShiftGoal } from '../core/types';
import type { I18nManager } from '../i18n/i18n';
import { ICON_CHECK, ICON_TIPS, ICON_TROPHY } from './icons';
import { localizeRankTitle } from './rank-labels';

export class LockerModalView {
  private readonly lockerRank: HTMLElement;
  private readonly lockerList: HTMLElement;
  private readonly tabCosmetics: HTMLElement;
  private readonly tabTrophies: HTMLElement;

  constructor(root: ParentNode) {
    const req = <T extends Element>(sel: string): T => {
      const el = root.querySelector<T>(sel);
      if (!el) throw new Error(`Missing locker modal element: ${sel}`);
      return el;
    };
    this.lockerRank = req('[data-locker-rank]');
    this.lockerList = req('[data-locker-list]');
    this.tabCosmetics = req('[data-locker-tab="cosmetics"]');
    this.tabTrophies = req('[data-locker-tab="trophies"]');
  }

  public render(
    activeTab: 'cosmetics' | 'trophies',
    save: SaveDataV1,
    shiftGoals: readonly ShiftGoal[],
    i18n: I18nManager,
  ): void {
    this.tabCosmetics.classList.toggle('is-tab-active', activeTab === 'cosmetics');
    this.tabTrophies.classList.toggle('is-tab-active', activeTab === 'trophies');

    const rank = computeMasteryRank(save.progression.xp);
    const title = localizeRankTitle(rank.title, i18n.getLocale());

    this.lockerRank.innerHTML = `
      <div class="stat-chip cyan">${i18n.t('menu.statsRank', { level: rank.level, title })}</div>
      <div class="stat-chip gold">${ICON_TIPS}<span>${i18n.formatNumber(save.progression.tipsBalance)}</span></div>
    `;

    if (activeTab === 'cosmetics') {
      this.lockerList.innerHTML = COSMETICS.map((item) => {
        const unlocked = save.cosmetics.unlockedIds.includes(item.id);
        const equipped =
          save.cosmetics.equippedRopeId === item.id ||
          save.cosmetics.equippedStampId === item.id ||
          save.cosmetics.equippedTrailId === item.id ||
          save.cosmetics.equippedThemeId === item.id;
        const btnLabel = equipped
          ? i18n.t('locker.equipped')
          : unlocked
            ? i18n.t('locker.equip')
            : i18n.t('locker.buy', { price: item.priceTips });
        return `
          <div class="list-item ${unlocked ? 'unlocked' : ''}">
            <div class="list-item-main">
              <span class="swatch-dual" style="--swatch-a:${item.primaryColor}; --swatch-b:${item.secondaryColor}"></span>
              <div class="list-item-text">
                <strong>${i18n.t(`cosmetic.${item.id}`)}</strong>
                <small>${i18n.t(`locker.category.${item.category}`)}</small>
              </div>
            </div>
            <button type="button" class="btn-secondary toggle-pill ${equipped ? 'is-on' : ''}" ${
              equipped ? 'disabled' : ''
            } data-cosmetic-id="${item.id}">${btnLabel}</button>
          </div>
        `;
      }).join('');
      return;
    }

    const goalsHtml = shiftGoals
      .map((g) => {
        const pct = Math.min(100, Math.round((g.progress / Math.max(1, g.target)) * 100));
        return `
          <div class="list-item ${g.claimed ? 'unlocked' : ''}">
            <div class="list-item-text">
              <strong>${i18n.t(`goal.${g.id}`)}</strong>
              <small>${i18n.t('locker.goalSub', { reward: g.rewardTips })}</small>
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            </div>
            <span class="stat-pill cyan">${i18n.formatNumber(g.progress)}/${i18n.formatNumber(g.target)}</span>
          </div>
        `;
      })
      .join('');

    const achHtml = ACHIEVEMENTS.map((a) => {
      const done = save.achievements[a.id] !== undefined;
      return `
        <div class="list-item ${done ? 'unlocked' : ''}">
          <div class="list-item-main">
            <span class="ach-badge ${done ? 'is-done' : ''}">${done ? ICON_TROPHY : ICON_CHECK}</span>
            <div class="list-item-text">
              <strong>${i18n.t(`ach.${a.id}.title`)}</strong>
              <small>${i18n.t(`ach.${a.id}.desc`)}</small>
            </div>
          </div>
          <span class="stat-pill ${done ? 'gold' : ''}">+${i18n.formatNumber(a.rewardTips)}</span>
        </div>
      `;
    }).join('');

    this.lockerList.innerHTML = goalsHtml + achHtml;
  }
}
