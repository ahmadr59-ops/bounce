import { CLUB_META } from '../config/clubs.data';
import type { SaveDataV1, ShiftDefinition } from '../core/types';
import type { I18nManager } from '../i18n/i18n';
import { ICON_CROWN, ICON_LOCK } from './icons';

export class ClubsModalView {
  private readonly clubTabs: HTMLElement;
  private readonly shiftGrid: HTMLElement;

  constructor(root: ParentNode) {
    const req = <T extends Element>(sel: string): T => {
      const el = root.querySelector<T>(sel);
      if (!el) throw new Error(`Missing clubs modal element: ${sel}`);
      return el;
    };
    this.clubTabs = req('[data-club-tabs]');
    this.shiftGrid = req('[data-shift-grid]');
  }

  public render(
    selectedClub: number,
    careerShifts: readonly ShiftDefinition[],
    save: SaveDataV1,
    i18n: I18nManager,
  ): void {
    this.clubTabs.innerHTML = CLUB_META.map(
      (c) => `
        <button type="button" class="btn-secondary club-tab-btn ${
          selectedClub === c.clubIndex ? 'is-selected' : ''
        }" style="--club-accent:${c.accentColor};" data-select-club="${c.clubIndex}">${i18n.t('clubs.tab', {
          n: c.clubIndex,
        })}</button>
      `,
    ).join('');

    const startIdx = CLUB_META.filter((c) => c.clubIndex < selectedClub).reduce(
      (sum, c) => sum + c.shiftCount,
      0,
    );
    const meta = CLUB_META.find((c) => c.clubIndex === selectedClub);
    const count = meta?.shiftCount ?? 12;

    let cells = '';
    for (let i = 0; i < count; i++) {
      const globalIdx = startIdx + i;
      const shift = careerShifts[globalIdx];
      if (!shift) continue;
      const unlocked = globalIdx <= save.progression.highestUnlockedShiftIndex;
      const rec = save.progression.shiftRecords[shift.id];
      const starsStr = rec && rec.stars > 0 ? '★'.repeat(rec.stars) : '☆☆☆';
      cells += `
        <button type="button" class="vault-cell ${unlocked ? '' : 'locked'} ${
          rec?.perfect ? 'perfect' : ''
        } ${shift.isBoss ? 'boss' : ''}" ${unlocked ? '' : 'disabled'} data-launch-shift="${globalIdx}">
          <span class="vault-cell-num">${shift.isBoss ? ICON_CROWN : ''}${i18n.formatNumber(i + 1)}</span>
          <span class="vault-cell-stars">${unlocked ? starsStr : ICON_LOCK}</span>
        </button>
      `;
    }
    this.shiftGrid.innerHTML = cells;
  }
}
