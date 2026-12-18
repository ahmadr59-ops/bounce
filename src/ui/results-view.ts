import { selectTabloidHeadlineKey } from '../core/share/challenge-codec';
import type { ShiftSnapshot } from '../core/simulation/shift-controller';
import type { I18nManager } from '../i18n/i18n';

export class ResultsView {
  private readonly resultTitle: HTMLElement;
  private readonly resultStars: HTMLElement;
  private readonly perfectBadge: HTMLElement;
  private readonly resultHeadline: HTMLElement;
  private readonly resultLines: HTMLElement;
  private readonly btnResultNext: HTMLButtonElement;
  private readonly btnResultRetry: HTMLButtonElement;
  private readonly btnResultAssist: HTMLButtonElement;
  private readonly overtimeSummary: HTMLElement;
  private readonly btnOvertimeNext: HTMLButtonElement | null;

  constructor(root: ParentNode) {
    const req = <T extends Element>(sel: string): T => {
      const el = root.querySelector<T>(sel);
      if (!el) throw new Error(`Missing result view element: ${sel}`);
      return el;
    };
    this.resultTitle = req('[data-result-title]');
    this.resultStars = req('[data-result-stars]');
    this.perfectBadge = req('[data-perfect-badge]');
    this.resultHeadline = req('[data-result-headline]');
    this.resultLines = req('[data-result-lines]');
    this.btnResultNext = req<HTMLButtonElement>('[data-action="next"]');
    this.btnResultRetry = req<HTMLButtonElement>('[data-action="retry"]');
    this.btnResultAssist = req<HTMLButtonElement>('[data-action="activate-assist"]');
    this.overtimeSummary = req('[data-overtime-summary]');
    this.btnOvertimeNext = root.querySelector<HTMLButtonElement>('[data-action="overtime-next"]');
  }

  public renderWaveChoice(
    overtimeTipsBank: number,
    overtimeWaveCount: number,
    snap: ShiftSnapshot,
    i18n: I18nManager,
  ): void {
    const nextWave = overtimeWaveCount + 2;
    this.overtimeSummary.textContent = i18n.t('overtime.summary', {
      tips: overtimeTipsBank + snap.shiftTips,
      waves: overtimeWaveCount + 1,
      next: nextWave,
    });
    if (this.btnOvertimeNext) {
      this.btnOvertimeNext.textContent = i18n.t('overtime.nextWave', { next: nextWave });
    }
  }

  public renderShiftResult(snap: ShiftSnapshot, i18n: I18nManager): void {
    const r = snap.lastResult;
    if (!r) return;

    this.resultTitle.textContent = i18n.t(r.cleared ? 'result.cleared' : 'result.fired');
    this.resultTitle.className = `result-title ${r.cleared ? 'win' : 'fail'}`;
    this.resultStars.textContent = '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars);
    this.perfectBadge.classList.toggle('hidden', !r.perfectShift);

    const headlineKey = selectTabloidHeadlineKey(r.cleared, r.perfectShift, r.lastDisaster);
    this.resultHeadline.textContent = i18n.t(headlineKey);

    this.resultLines.innerHTML = `
      <div class="stat-box">
        <span class="stat-box-label">${i18n.t('result.tipsEarned')}</span>
        <strong class="stat-box-val cyan">+${i18n.formatNumber(r.totalTips)}</strong>
      </div>
      <div class="stat-box">
        <span class="stat-box-label">${i18n.t('result.correctGuests')}</span>
        <strong class="stat-box-val">${i18n.formatNumber(r.correctCount)}</strong>
      </div>
      <div class="stat-box">
        <span class="stat-box-label">${i18n.t('result.maxCombo')}</span>
        <strong class="stat-box-val gold">${i18n.formatNumber(r.maxCombo)}x</strong>
      </div>
      <div class="stat-box">
        <span class="stat-box-label">${i18n.t('result.mistakes')}</span>
        <strong class="stat-box-val ${r.mistakeCount > 0 ? 'rose' : ''}">${i18n.formatNumber(r.mistakeCount)}</strong>
      </div>
    `;

    const hasNext = snap.mode === 'CAREER' && snap.shiftIndex + 1 < snap.totalShifts;
    this.btnResultNext.classList.toggle('hidden', !r.cleared);
    this.btnResultNext.textContent = i18n.t(hasNext ? 'result.nextShift' : 'result.playAgain');
    this.btnResultRetry.classList.toggle('hidden', r.cleared);
    this.btnResultAssist.classList.toggle('hidden', r.cleared || !snap.assistAvailable);
  }
}
