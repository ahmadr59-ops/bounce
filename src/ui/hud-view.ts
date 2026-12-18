import type { ShiftSnapshot } from '../core/simulation/shift-controller';
import type { I18nManager } from '../i18n/i18n';
import { ICON_HAPTICS, ICON_PAUSE, ICON_SOUND_OFF, ICON_SOUND_ON } from './icons';

export class HudView {
  private readonly hudBar: HTMLElement;
  private readonly hudShift: HTMLElement;
  private readonly hudHearts: HTMLElement;
  private readonly hudFever: HTMLElement;
  private readonly hudTips: HTMLElement;
  private readonly hudSubRow: HTMLElement;
  private readonly btnSound: HTMLButtonElement;
  private readonly btnHaptics: HTMLButtonElement;
  private readonly btnPause: HTMLButtonElement;

  constructor(root: ParentNode) {
    const req = <T extends Element>(sel: string): T => {
      const el = root.querySelector<T>(sel);
      if (!el) throw new Error(`Missing HUD element: ${sel}`);
      return el;
    };

    this.hudBar = req('[data-hud-bar]');
    this.hudShift = req('[data-hud-shift]');
    this.hudHearts = req('[data-hud-hearts]');
    this.hudFever = req('[data-hud-fever]');
    this.hudTips = req('[data-hud-tips]');
    this.hudSubRow = req('[data-hud-sub]');
    this.btnSound = req<HTMLButtonElement>('[data-btn-sound]');
    this.btnHaptics = req<HTMLButtonElement>('[data-btn-haptics]');
    this.btnPause = req<HTMLButtonElement>('[data-btn-pause]');
  }

  public syncControlButtons(sfxEnabled: boolean, hapticsEnabled: boolean, i18n: I18nManager): void {
    this.btnSound.innerHTML = sfxEnabled ? ICON_SOUND_ON : ICON_SOUND_OFF;
    this.btnSound.classList.toggle('is-off', !sfxEnabled);
    this.btnHaptics.innerHTML = ICON_HAPTICS;
    this.btnHaptics.classList.toggle('is-off', !hapticsEnabled);
    this.btnPause.innerHTML = ICON_PAUSE;

    this.btnSound.title = i18n.t('hud.soundToggle');
    this.btnHaptics.title = i18n.t('hud.hapticsToggle');
    this.btnPause.title = i18n.t('hud.pause');
  }

  public sync(snap: ShiftSnapshot, overtimeWaveCount: number, i18n: I18nManager): void {
    const active = snap.state !== 'MENU';
    this.hudBar.classList.toggle('is-menu', !active);
    this.hudSubRow.style.opacity = active ? '1' : '0';
    this.hudSubRow.style.pointerEvents = active ? 'none' : 'none';

    const idxStr = i18n.formatNumber(String(snap.shiftIndex + 1).padStart(2, '0'));
    const totalStr = i18n.formatNumber(String(snap.totalShifts).padStart(2, '0'));
    const key =
      snap.mode === 'DAILY'
        ? 'hud.daily'
        : snap.mode === 'OVERTIME'
          ? 'hud.overtime'
          : snap.mode === 'CHALLENGE'
            ? 'hud.challenge'
            : 'hud.shift';

    this.hudShift.textContent =
      snap.mode === 'OVERTIME'
        ? i18n.t(key, { n: i18n.formatNumber(overtimeWaveCount + 1) })
        : i18n.t(key, { n: idxStr, total: totalStr });

    this.hudHearts.textContent =
      '♥'.repeat(snap.heartsRemaining) + '♡'.repeat(snap.maxHearts - snap.heartsRemaining);

    this.hudFever.textContent = `${i18n.formatNumber(snap.feverMultiplier)}x (${i18n.formatNumber(snap.combo)})`;
    this.hudFever.classList.toggle('is-hot', snap.feverMultiplier >= 3);
    this.hudTips.textContent = `${i18n.formatNumber(snap.shiftTips)}`;
  }

  public setPauseEnabled(enabled: boolean): void {
    this.btnPause.disabled = !enabled;
    this.btnPause.style.opacity = enabled ? '1' : '0.35';
  }
}
