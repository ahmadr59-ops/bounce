import { ACHIEVEMENTS } from './config/achievements.data';
import { BALANCE } from './config/balance.config';
import { CLUB_META } from './config/clubs.data';
import { COSMETICS, findCosmeticById } from './config/cosmetics.data';
import { generateDailyShift } from './core/generator/daily-generator';
import { generateOvertimeWave, getCareerShifts } from './core/generator/shift-generator';
import {
  applyShiftResultToSave,
  computeMasteryRank,
  countTotalCareerStars,
  createShiftGoals,
  purchaseOrEquipCosmetic,
  updateShiftGoals,
} from './core/progression/career-engine';
import {
  buildChallengeQuery,
  parseChallengeQuery,
  selectTabloidHeadlineKey,
} from './core/share/challenge-codec';
import { ShiftController } from './core/simulation/shift-controller';
import type { SaveDataV1, ShiftDefinition, ShiftGoal, ShiftResult, ShiftState } from './core/types';
import { ProceduralAudio } from './engine/audio';
import { FeedbackController } from './engine/feedback';
import { HapticsController } from './engine/haptics';
import { FixedTimestepLoop } from './engine/loop';
import { ParticlePool } from './engine/particles';
import { FlyingGuestPool } from './engine/ragdoll';
import { GameRenderer } from './engine/renderer';
import { SwipeInputController } from './engine/swipe-input';
import { I18nManager, type LocaleCode } from './i18n/i18n';
import { LocalAnalyticsAdapter } from './services/analytics.adapter';
import { LocalCrashReporter } from './services/crash.adapter';
import { LocalMonetizationAdapter } from './services/monetization.adapter';
import {
  copyTextToClipboard,
  renderTabloidCardCanvas,
  shareOrDownloadTabloid,
} from './services/share.adapter';
import { SaveManager } from './services/storage.adapter';
import { LocalTimeService } from './services/time.adapter';
import { ErrorBoundaryView } from './ui/error-boundary';
import { SettingsModalView } from './ui/settings-modal';

function requireEl<T extends Element>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`Missing DOM element: ${selector}`);
  return el;
}

export class BounceApp {
  private readonly root: HTMLElement;
  private readonly careerShifts: readonly ShiftDefinition[];
  private readonly timeService: LocalTimeService;
  private readonly saveManager: SaveManager;
  private readonly i18n: I18nManager;
  private readonly analytics: LocalAnalyticsAdapter;
  private readonly crashReporter: LocalCrashReporter;
  private readonly monetization: LocalMonetizationAdapter;

  private readonly renderer: GameRenderer;
  private readonly particles: ParticlePool;
  private readonly ragdolls: FlyingGuestPool;
  private readonly feedback: FeedbackController;
  private readonly audio: ProceduralAudio;
  private readonly haptics: HapticsController;
  private readonly controller: ShiftController;
  private readonly input: SwipeInputController;
  private readonly loop: FixedTimestepLoop;

  private readonly settingsModal: SettingsModalView;
  private readonly errorBoundary: ErrorBoundaryView;

  private saveData: SaveDataV1;
  private shiftGoals: ShiftGoal[];
  private selectedClub = 1;
  private activeMenuSubScreen: 'none' | 'clubs' | 'locker' | 'settings' = 'none';
  private activeLockerTab: 'cosmetics' | 'trophies' = 'cosmetics';
  private overtimeRunSeed: number;
  private overtimeWaveCount = 0;
  private overtimeTipsBank = 0;
  private vipSortedInShift = 0;
  private bouncedInShift = 0;
  private lastViewportSize: { width: number; height: number };

  private retryUnlockTimer: number | null = null;
  private toastTimer: number | null = null;
  private disposed = false;

  private readonly canvas: HTMLCanvasElement;
  private readonly hudShift: HTMLElement;
  private readonly hudHearts: HTMLElement;
  private readonly hudFever: HTMLElement;
  private readonly hudTips: HTMLElement;
  private readonly hudSubRow: HTMLElement;
  private readonly btnSound: HTMLButtonElement;
  private readonly btnHaptics: HTMLButtonElement;
  private readonly btnPause: HTMLButtonElement;

  private readonly screenMenu: HTMLElement;
  private readonly screenClubs: HTMLElement;
  private readonly screenLocker: HTMLElement;
  private readonly screenSettings: HTMLElement;
  private readonly screenPause: HTMLElement;
  private readonly screenResult: HTMLElement;
  private readonly screenWaveChoice: HTMLElement;

  private readonly menuStats: HTMLElement;
  private readonly btnDaily: HTMLButtonElement;
  private readonly btnOvertime: HTMLButtonElement;
  private readonly clubTabs: HTMLElement;
  private readonly shiftGrid: HTMLElement;
  private readonly lockerRank: HTMLElement;
  private readonly lockerList: HTMLElement;

  private readonly resultTitle: HTMLElement;
  private readonly resultStars: HTMLElement;
  private readonly perfectBadge: HTMLElement;
  private readonly resultHeadline: HTMLElement;
  private readonly resultLines: HTMLElement;
  private readonly btnResultNext: HTMLButtonElement;
  private readonly btnResultRetry: HTMLButtonElement;
  private readonly btnResultAssist: HTMLButtonElement;
  private readonly overtimeSummary: HTMLElement;
  private readonly toastEl: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
    this.careerShifts = getCareerShifts();
    this.timeService = new LocalTimeService();
    this.saveManager = new SaveManager(undefined, () => this.timeService.nowUtcMs());
    this.saveData = this.saveManager.load();

    if (
      this.saveData.stats.totalShifts === 0 &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches &&
      !this.saveData.settings.reducedMotion
    ) {
      this.saveData = {
        ...this.saveData,
        settings: { ...this.saveData.settings, reducedMotion: true },
      };
      this.saveManager.save(this.saveData);
    }

    this.i18n = new I18nManager(this.saveData.settings.language);
    this.i18n.applyToDocument();

    this.analytics = new LocalAnalyticsAdapter({
      initialConsent: this.saveData.settings.analyticsConsent,
      nowFn: () => this.timeService.nowUtcMs(),
    });
    this.crashReporter = new LocalCrashReporter({
      nowFn: () => this.timeService.nowUtcMs(),
    });
    this.monetization = new LocalMonetizationAdapter(false);

    this.shiftGoals = createShiftGoals(this.timeService.nowUtcMs() >>> 0);
    this.overtimeRunSeed = this.timeService.nowUtcMs() >>> 0;
    this.lastViewportSize = {
      width: typeof window !== 'undefined' ? window.innerWidth : 400,
      height: typeof window !== 'undefined' ? window.innerHeight : 700,
    };

    this.renderShellMarkup();

    this.canvas = requireEl<HTMLCanvasElement>(root, '.game-canvas');
    this.hudShift = requireEl<HTMLElement>(root, '[data-hud-shift]');
    this.hudHearts = requireEl<HTMLElement>(root, '[data-hud-hearts]');
    this.hudFever = requireEl<HTMLElement>(root, '[data-hud-fever]');
    this.hudTips = requireEl<HTMLElement>(root, '[data-hud-tips]');
    this.hudSubRow = requireEl<HTMLElement>(root, '[data-hud-sub]');
    this.btnSound = requireEl<HTMLButtonElement>(root, '[data-btn-sound]');
    this.btnHaptics = requireEl<HTMLButtonElement>(root, '[data-btn-haptics]');
    this.btnPause = requireEl<HTMLButtonElement>(root, '[data-btn-pause]');

    this.screenMenu = requireEl<HTMLElement>(root, '[data-screen="menu"]');
    this.screenClubs = requireEl<HTMLElement>(root, '[data-screen="clubs"]');
    this.screenLocker = requireEl<HTMLElement>(root, '[data-screen="locker"]');
    this.screenSettings = requireEl<HTMLElement>(root, '[data-screen="settings"]');
    this.screenPause = requireEl<HTMLElement>(root, '[data-screen="pause"]');
    this.screenResult = requireEl<HTMLElement>(root, '[data-screen="result"]');
    this.screenWaveChoice = requireEl<HTMLElement>(root, '[data-screen="wave-choice"]');

    this.menuStats = requireEl<HTMLElement>(root, '[data-menu-stats]');
    this.btnDaily = requireEl<HTMLButtonElement>(root, '[data-action="play-daily"]');
    this.btnOvertime = requireEl<HTMLButtonElement>(root, '[data-action="play-overtime"]');
    this.clubTabs = requireEl<HTMLElement>(root, '[data-club-tabs]');
    this.shiftGrid = requireEl<HTMLElement>(root, '[data-shift-grid]');
    this.lockerRank = requireEl<HTMLElement>(root, '[data-locker-rank]');
    this.lockerList = requireEl<HTMLElement>(root, '[data-locker-list]');

    this.resultTitle = requireEl<HTMLElement>(root, '[data-result-title]');
    this.resultStars = requireEl<HTMLElement>(root, '[data-result-stars]');
    this.perfectBadge = requireEl<HTMLElement>(root, '[data-perfect-badge]');
    this.resultHeadline = requireEl<HTMLElement>(root, '[data-result-headline]');
    this.resultLines = requireEl<HTMLElement>(root, '[data-result-lines]');
    this.btnResultNext = requireEl<HTMLButtonElement>(root, '[data-action="next"]');
    this.btnResultRetry = requireEl<HTMLButtonElement>(root, '[data-action="retry"]');
    this.btnResultAssist = requireEl<HTMLButtonElement>(root, '[data-action="activate-assist"]');
    this.overtimeSummary = requireEl<HTMLElement>(root, '[data-overtime-summary]');
    this.toastEl = requireEl<HTMLElement>(root, '[data-toast]');

    this.settingsModal = new SettingsModalView(this.screenSettings);
    this.errorBoundary = new ErrorBoundaryView(
      requireEl<HTMLElement>(root, '[data-system-banner]'),
    );
    this.errorBoundary.setDegradedStorage(this.saveManager.isDegradedMode());
    this.errorBoundary.render(this.i18n);

    this.renderer = new GameRenderer(this.canvas);
    this.particles = new ParticlePool();
    this.ragdolls = new FlyingGuestPool();
    this.feedback = new FeedbackController();
    this.audio = new ProceduralAudio();
    this.haptics = new HapticsController();

    this.applySettingsToSubsystems();

    this.controller = new ShiftController(this.careerShifts, {
      onStateChange: (from, to) => this.handleStateChange(from, to),
      onRuleAnnounced: (rule) => {
        if (rule.type === 'REPLACE_RULE') this.audio.playRuleRip();
        else this.audio.playRulePopup();
      },
      onGuestSorted: (guest, outcome, combo, feverMult) => {
        const trail = findCosmeticById(this.saveData.cosmetics.equippedTrailId);
        const trailColor = trail?.primaryColor ?? '#ff2e93';
        const dir = outcome.action === 'TIMEOUT' ? 'LEFT' : outcome.action;
        this.ragdolls.launch(
          guest.traits,
          BALANCE.playfield.cardAnchorX,
          BALANCE.playfield.cardAnchorY,
          dir,
          trailColor,
        );

        if (dir === 'LEFT') {
          this.bouncedInShift += 1;
          this.particles.spawnYeetCloud(140, 420, trailColor);
          this.audio.playBounceYeet();
          this.haptics.bounce();
        } else if (dir === 'RIGHT') {
          this.particles.spawnAdmitBurst(290, 440, '#00f5d4');
          this.audio.playAdmit(combo);
          this.haptics.admit();
        } else {
          this.vipSortedInShift += 1;
          this.particles.spawnVipConfetti(200, 310);
          this.audio.playVipFanfare();
          this.haptics.vip();
        }

        this.particles.spawnPopup(
          200,
          360,
          `+${outcome.tipsEarned}${feverMult > 1 ? ` (${feverMult}x!)` : ''}`,
          dir === 'UP' ? '#ffd166' : '#00f5d4',
          feverMult >= 3 ? 1.2 : 1,
        );
        this.audio.setShiftMusicState(true, feverMult);
      },
      onMistake: (guest, outcome) => {
        this.ragdolls.launch(
          guest.traits,
          BALANCE.playfield.cardAnchorX,
          BALANCE.playfield.cardAnchorY,
          outcome.action === 'TIMEOUT' ? 'LEFT' : outcome.action,
          '#ff3366',
        );
        this.particles.spawnMistakeBurst(200, 200);
        this.feedback.addShake(11);
        this.feedback.triggerFlash('#ff3366', 0.35);
        this.audio.playRecordScratch();
        this.audio.setShiftMusicState(true, 1);
        this.haptics.mistake();
      },
      onShiftComplete: (result) => this.handleShiftComplete(result),
    });

    this.input = new SwipeInputController(this.canvas, {
      onTapCanvas: () => {
        this.audio.unlock();
        if (this.controller.skipRuleAnnouncement()) {
          this.audio.playUiClick();
        }
      },
      onSwipeCommit: (dir) => {
        this.audio.unlock();
        this.controller.submitSwipe(dir);
      },
      onPointerCancel: () => {
        if (this.controller.getState() === 'QUEUE_ACTIVE') {
          this.controller.pause();
          this.syncOverlays();
        }
      },
      onShortcutRetry: () => {
        const s = this.controller.getState();
        if (s === 'SHIFT_FIRED' || s === 'SHIFT_CLEAR') {
          this.triggerInstantRetry();
        }
      },
      onShortcutPauseToggle: () => {
        const s = this.controller.getState();
        if (s === 'PAUSED') this.controller.resume();
        else this.controller.pause();
        this.syncOverlays();
      },
      onShortcutMuteToggle: () => this.toggleSetting('sfxEnabled'),
    });
    this.input.setScale(this.renderer.getScale());

    this.loop = new FixedTimestepLoop({
      onFixedStep: (dtSec) => this.controller.stepFixed(dtSec),
      onRender: (frameDtSec) => {
        this.particles.update(frameDtSec);
        this.ragdolls.update(frameDtSec);
        const snap = this.controller.getSnapshot();
        const fb = this.feedback.update(frameDtSec);
        this.renderer.render(
          snap,
          fb,
          this.particles,
          this.ragdolls,
          this.input.getDragPreview(),
          frameDtSec,
        );
        this.syncHud(snap);
      },
    });

    this.bindEvents();
    this.crashReporter.attachGlobalHandlers(() => {
      this.errorBoundary.setRecoveredError(true);
      this.errorBoundary.render(this.i18n);
    });

    const incoming = parseChallengeQuery(window.location.search);
    if (incoming) {
      if (incoming.mode === 'daily' && incoming.date) {
        const shift = generateDailyShift(incoming.date);
        this.startLoadedShift([shift], 'CHALLENGE', 0, incoming.targetTips);
      } else {
        const idx = incoming.shiftIndex ?? 0;
        this.startLoadedShift(this.careerShifts, 'CHALLENGE', idx, incoming.targetTips);
      }
      this.showToast(
        this.i18n.t('toast.challengeLoaded', {
          tips: incoming.targetTips,
          combo: incoming.targetCombo,
        }),
      );
    }

    const loadNotice = this.saveManager.getLastLoadNotice();
    if (loadNotice) this.showToast(loadNotice);

    this.analytics.track('session_start', { lang: this.saveData.settings.language });
    this.applyLocalizedStaticLabels();
    this.syncOverlays();
    this.loop.start();
  }

  public getAnalytics(): LocalAnalyticsAdapter {
    return this.analytics;
  }

  public getCrashReporter(): LocalCrashReporter {
    return this.crashReporter;
  }

  public getMonetization(): LocalMonetizationAdapter {
    return this.monetization;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.retryUnlockTimer !== null) window.clearTimeout(this.retryUnlockTimer);
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);

    this.loop.dispose();
    this.input.dispose();
    this.audio.dispose();
    this.crashReporter.detach();

    this.root.removeEventListener('click', this.handleRootClick);
    this.btnSound.removeEventListener('click', this.handleSoundClick);
    this.btnHaptics.removeEventListener('click', this.handleHapticsClick);
    this.btnPause.removeEventListener('click', this.handlePauseClick);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('online', this.handleNetworkChange);
    window.removeEventListener('offline', this.handleNetworkChange);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private renderShellMarkup(): void {
    this.root.innerHTML = `
      <div class="stage-wrap">
        <canvas class="game-canvas" aria-label="BOUNCE Playfield"></canvas>

        <header class="hud-top">
          <div class="hud-pill">
            <span data-hud-shift></span>
            <span aria-hidden="true">•</span>
            <span data-hud-hearts>♥♥♥</span>
          </div>
          <div class="hud-actions">
            <button type="button" class="icon-btn" data-btn-sound>🔊</button>
            <button type="button" class="icon-btn" data-btn-haptics>📳</button>
            <button type="button" class="icon-btn" data-btn-pause>❚❚</button>
          </div>
        </header>

        <div class="hud-sub-row" data-hud-sub>
          <span class="fever-pill" data-hud-fever>1x</span>
          <span class="tips-pill" data-hud-tips>0 💵</span>
        </div>

        <section class="overlay" data-screen="menu">
          <div class="card">
            <h1 class="title-logo" data-i18n="appTitle"></h1>
            <p class="subtitle" data-i18n="subtitle"></p>
            <div class="stats-bar" data-menu-stats></div>
            <div class="btn-stack">
              <button type="button" class="btn-primary" data-action="play-career" data-i18n="menu.continueCareer"></button>
              <button type="button" class="btn-secondary" data-action="open-clubs" data-i18n="menu.selectShift"></button>
              <button type="button" class="btn-primary gold" data-action="play-daily"></button>
              <button type="button" class="btn-secondary" data-action="play-overtime"></button>
              <div class="btn-row">
                <button type="button" class="btn-secondary" data-action="open-locker" data-i18n="menu.lockerAndTrophies"></button>
                <button type="button" class="btn-secondary" data-action="open-settings" data-i18n="menu.settings"></button>
              </div>
            </div>
          </div>
        </section>

        <section class="overlay hidden" data-screen="clubs">
          <div class="card">
            <h2 class="result-title" data-i18n="clubs.title"></h2>
            <div class="btn-row" style="grid-template-columns: repeat(3, 1fr); margin-bottom: 8px;" data-club-tabs></div>
            <div class="vault-grid" data-shift-grid></div>
            <button type="button" class="btn-secondary" data-action="close-modal" data-i18n="common.back"></button>
          </div>
        </section>

        <section class="overlay hidden" data-screen="locker">
          <div class="card">
            <h2 class="result-title" data-i18n="locker.title"></h2>
            <div class="stats-bar" data-locker-rank></div>
            <div class="btn-row" style="margin-bottom:8px;">
              <button type="button" class="btn-secondary" data-locker-tab="cosmetics" data-i18n="locker.cosmeticsTab"></button>
              <button type="button" class="btn-secondary" data-locker-tab="trophies" data-i18n="locker.trophiesTab"></button>
            </div>
            <div class="list-scroll" data-locker-list></div>
            <button type="button" class="btn-secondary" data-action="close-modal" data-i18n="common.back"></button>
          </div>
        </section>

        <section class="overlay hidden" data-screen="settings"></section>

        <section class="overlay hidden" data-screen="pause">
          <div class="card">
            <h2 class="result-title" data-i18n="pause.title"></h2>
            <p class="subtitle" data-i18n="pause.sub"></p>
            <div class="btn-stack">
              <button type="button" class="btn-primary" data-action="resume" data-i18n="pause.resume"></button>
              <button type="button" class="btn-secondary" data-action="retry" data-i18n="pause.retry"></button>
              <button type="button" class="btn-secondary" data-action="menu" data-i18n="common.mainMenu"></button>
            </div>
          </div>
        </section>

        <section class="overlay hidden" data-screen="result">
          <div class="card">
            <h2 class="result-title" data-result-title></h2>
            <div class="stars-row" data-result-stars>★★★</div>
            <div class="perfect-badge hidden" data-perfect-badge data-i18n="result.perfectBadge"></div>
            <p class="subtitle" data-result-headline></p>
            <div class="score-lines" data-result-lines></div>
            <div class="btn-stack">
              <button type="button" class="btn-primary" data-action="next"></button>
              <button type="button" class="btn-primary danger" data-action="retry" data-i18n="result.retryShift"></button>
              <button type="button" class="btn-secondary hidden" data-action="activate-assist" data-i18n="result.assistBtn"></button>
              <div class="btn-row">
                <button type="button" class="btn-secondary" data-action="share-tabloid" data-i18n="result.shareTabloid"></button>
                <button type="button" class="btn-secondary" data-action="copy-challenge" data-i18n="result.copyChallenge"></button>
              </div>
              <button type="button" class="btn-secondary" data-action="menu" data-i18n="common.mainMenu"></button>
            </div>
          </div>
        </section>

        <section class="overlay hidden" data-screen="wave-choice">
          <div class="card">
            <h2 class="result-title win" data-i18n="overtime.title"></h2>
            <p class="subtitle" data-overtime-summary></p>
            <div class="btn-stack">
              <button type="button" class="btn-primary gold" data-action="overtime-clockout" data-i18n="overtime.clockOut"></button>
              <button type="button" class="btn-primary" data-action="overtime-next"></button>
            </div>
          </div>
        </section>

        <div class="system-banner hidden" data-system-banner></div>
        <div class="toast hidden" data-toast></div>
      </div>
    `;
  }

  private bindEvents(): void {
    this.btnSound.addEventListener('click', this.handleSoundClick);
    this.btnHaptics.addEventListener('click', this.handleHapticsClick);
    this.btnPause.addEventListener('click', this.handlePauseClick);
    this.root.addEventListener('click', this.handleRootClick);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('online', this.handleNetworkChange);
    window.addEventListener('offline', this.handleNetworkChange);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private readonly handleSoundClick = (): void => {
    this.audio.unlock();
    this.toggleSetting('sfxEnabled');
    this.audio.playUiClick();
  };

  private readonly handleHapticsClick = (): void => {
    this.audio.unlock();
    this.toggleSetting('hapticsEnabled');
    if (this.saveData.settings.hapticsEnabled) this.haptics.tap();
    this.audio.playUiClick();
  };

  private readonly handlePauseClick = (): void => {
    this.audio.unlock();
    this.audio.playUiClick();
    this.controller.pause();
    this.syncOverlays();
  };

  private readonly handleResize = (): void => {
    const newW = window.innerWidth;
    const newH = window.innerHeight;
    const major =
      Math.abs(newW - this.lastViewportSize.width) > 120 ||
      Math.abs(newH - this.lastViewportSize.height) > 120;
    this.lastViewportSize = { width: newW, height: newH };

    const s = this.controller.getState();
    if (major && (s === 'QUEUE_ACTIVE' || s === 'RULE_ANNOUNCE' || s === 'FLASHBACK_FEEDBACK')) {
      this.input.resetActivePointer();
      this.controller.pause();
      this.showToast(this.i18n.t('toast.resizePaused'));
      this.syncOverlays();
    }

    this.input.setScale(this.renderer.resize());
  };

  private readonly handleNetworkChange = (): void => {
    this.errorBoundary.setOffline(!navigator.onLine);
    this.errorBoundary.render(this.i18n);
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.input.resetActivePointer();
      const prev = this.controller.getState();
      this.controller.pause();
      this.audio.setSuspendedForBackground(true);
      this.loop.setPausedForBackground(true);
      if (prev !== 'MENU') {
        this.saveManager.save(this.saveData);
      }
      this.syncOverlays();
    } else {
      this.audio.setSuspendedForBackground(false);
      this.loop.setPausedForBackground(false);
    }
  };

  private readonly handleRootClick = async (e: Event): Promise<void> => {
    const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('button');
    if (!target || (target as HTMLButtonElement).disabled) return;

    this.audio.unlock();
    this.audio.playUiClick();
    this.haptics.tap();

    if (this.errorBoundary.handleClick(target, this.i18n)) return;

    if (
      this.settingsModal.handleClick(target, this.saveData, this.i18n, {
        onLanguageChange: (lang) => this.changeLanguage(lang),
        onToggleSetting: (key) => this.toggleSetting(key),
        onResetConfirmed: () => this.resetAllProgress(),
      })
    ) {
      return;
    }

    const clubAttr = target.dataset.selectClub;
    if (clubAttr) {
      this.selectedClub = Number(clubAttr);
      this.renderClubsModal();
      return;
    }

    const launchShiftAttr = target.dataset.launchShift;
    if (launchShiftAttr) {
      const idx = Number(launchShiftAttr);
      this.activeMenuSubScreen = 'none';
      this.startLoadedShift(this.careerShifts, 'CAREER', idx);
      return;
    }

    const lockerTabAttr = target.dataset.lockerTab;
    if (lockerTabAttr === 'cosmetics' || lockerTabAttr === 'trophies') {
      this.activeLockerTab = lockerTabAttr;
      this.renderLockerModal();
      return;
    }

    const cosmeticId = target.dataset.cosmeticId;
    if (cosmeticId) {
      const res = purchaseOrEquipCosmetic(this.saveData, cosmeticId);
      if (res.success) {
        this.saveData = res.nextSave;
        this.saveManager.save(this.saveData);
        this.applySettingsToSubsystems();
        this.analytics.track('cosmetic_unlock', { cosmeticId });
        this.renderLockerModal();
      } else {
        this.showToast(this.i18n.t('toast.notEnoughTips'));
      }
      return;
    }

    const action = target.dataset.action;
    if (!action) return;

    if (action === 'play-career') {
      const idx = Math.min(
        this.saveData.progression.highestUnlockedShiftIndex,
        this.careerShifts.length - 1,
      );
      this.startLoadedShift(this.careerShifts, 'CAREER', idx);
    } else if (action === 'open-clubs') {
      this.activeMenuSubScreen = 'clubs';
    } else if (action === 'open-locker') {
      this.activeMenuSubScreen = 'locker';
    } else if (action === 'open-settings') {
      this.settingsModal.resetConfirmationState();
      this.activeMenuSubScreen = 'settings';
    } else if (action === 'close-modal') {
      this.activeMenuSubScreen = 'none';
    } else if (action === 'play-daily') {
      const shift = generateDailyShift(this.timeService.getTodayUtcDate());
      this.startLoadedShift([shift], 'DAILY', 0);
    } else if (action === 'play-overtime') {
      this.startOvertimeRun();
    } else if (action === 'overtime-clockout') {
      this.controller.clockOutOvertime();
    } else if (action === 'overtime-next') {
      this.overtimeWaveCount += 1;
      const nextMult = 1 + this.overtimeWaveCount * 0.5;
      const nextShift = generateOvertimeWave(this.overtimeWaveCount, this.overtimeRunSeed);
      this.vipSortedInShift = 0;
      this.bouncedInShift = 0;
      this.controller.appendOvertimeWave(nextShift, nextMult);
    } else if (action === 'activate-assist') {
      this.vipSortedInShift = 0;
      this.bouncedInShift = 0;
      this.controller.retryCurrentShift();
      if (this.controller.activateAssist()) {
        this.analytics.track('assist_used', { shift: this.controller.getCurrentShift().id });
        this.showToast(this.i18n.t('toast.assistActive'));
      }
    } else if (action === 'resume') {
      this.controller.resume();
    } else if (action === 'retry') {
      this.triggerInstantRetry();
      return;
    } else if (action === 'next') {
      this.vipSortedInShift = 0;
      this.bouncedInShift = 0;
      const moved = this.controller.advanceNextShift();
      if (!moved) {
        if (this.controller.getMode() === 'DAILY') {
          this.startLoadedShift([generateDailyShift(this.timeService.getTodayUtcDate())], 'DAILY', 0);
        } else {
          this.controller.startShift(0);
        }
      }
    } else if (action === 'share-tabloid') {
      const snap = this.controller.getSnapshot();
      if (snap.lastResult) {
        const headlineKey = selectTabloidHeadlineKey(
          snap.lastResult.cleared,
          snap.lastResult.perfectShift,
          snap.lastResult.lastDisaster,
        );
        const card = renderTabloidCardCanvas(snap.lastResult, {
          masthead: this.i18n.t('tabloid.masthead'),
          headline: this.i18n.t(headlineKey),
          subline: `${this.i18n.t('tabloid.subline')} • ${this.timeService.getTodayUtcDate()}`,
          tipsLabel: this.i18n.t('tabloid.tipsLabel'),
          comboLabel: this.i18n.t('tabloid.comboLabel'),
          starsText: snap.lastResult.cleared
            ? '★'.repeat(snap.lastResult.stars) + '☆'.repeat(3 - snap.lastResult.stars)
            : '✗ ✗ ✗',
        });
        const outcome = await shareOrDownloadTabloid(
          card,
          `bounce-${snap.shift.id}.png`,
          `BOUNCE! ${snap.lastResult.totalTips} tips!`,
        );
        this.showToast(
          this.i18n.t(outcome === 'shared' ? 'toast.tabloidShared' : 'toast.tabloidDownloaded'),
        );
      }
    } else if (action === 'copy-challenge') {
      const snap = this.controller.getSnapshot();
      if (snap.lastResult) {
        const query = buildChallengeQuery({
          mode: snap.mode === 'DAILY' ? 'daily' : 'career',
          date: snap.mode === 'DAILY' ? this.timeService.getTodayUtcDate() : undefined,
          shiftIndex: snap.mode === 'DAILY' ? undefined : snap.shiftIndex,
          targetTips: snap.lastResult.totalTips,
          targetCombo: snap.lastResult.maxCombo,
        });
        const url = `${window.location.origin}${window.location.pathname}${query}`;
        const copied = await copyTextToClipboard(url);
        this.showToast(
          copied
            ? this.i18n.t('toast.challengeCopied')
            : this.i18n.t('toast.challengeReady', { len: query.length }),
        );
      }
    } else if (action === 'menu') {
      this.particles.clear();
      this.ragdolls.clear();
      this.feedback.reset();
      this.input.resetActivePointer();
      this.audio.setShiftMusicState(false, 1);
      this.activeMenuSubScreen = 'none';
      this.controller.returnToMenu();
    }

    this.syncOverlays();
  };

  private startLoadedShift(
    shifts: readonly ShiftDefinition[],
    mode: 'CAREER' | 'DAILY' | 'OVERTIME' | 'CHALLENGE',
    shiftIndex: number,
    challengeTargetTips: number | null = null,
  ): void {
    this.particles.clear();
    this.ragdolls.clear();
    this.feedback.reset();
    this.vipSortedInShift = 0;
    this.bouncedInShift = 0;
    this.controller.loadShifts(shifts, { mode, shiftIndex, challengeTargetTips });
    this.controller.startShift(shiftIndex);
    this.analytics.track('shift_start', { mode, shift: shifts[shiftIndex]?.id ?? '' });
    this.syncOverlays();
  }

  private startOvertimeRun(): void {
    this.overtimeRunSeed = this.timeService.nowUtcMs() >>> 0;
    this.overtimeWaveCount = 0;
    this.overtimeTipsBank = 0;
    const firstWave = generateOvertimeWave(0, this.overtimeRunSeed);
    this.startLoadedShift([firstWave], 'OVERTIME', 0);
  }

  private handleStateChange(_from: ShiftState, to: ShiftState): void {
    const activeInShift =
      to === 'RULE_ANNOUNCE' || to === 'QUEUE_ACTIVE' || to === 'FLASHBACK_FEEDBACK';
    this.audio.setShiftMusicState(activeInShift, this.controller.getSnapshot().feverMultiplier);
    if (to === 'WAVE_CHOICE') {
      const snap = this.controller.getSnapshot();
      this.overtimeTipsBank += snap.shiftTips;
    }
    this.syncOverlays();
  }

  private handleShiftComplete(result: ShiftResult): void {
    const snap = this.controller.getSnapshot();
    const nowMs = this.timeService.nowUtcMs();
    const applied = applyShiftResultToSave(
      this.saveData,
      result,
      snap.shiftIndex,
      snap.mode,
      this.vipSortedInShift,
      this.bouncedInShift,
      nowMs,
    );
    this.saveData = applied.nextSave;

    const goalRes = updateShiftGoals(this.shiftGoals, result, this.vipSortedInShift);
    this.shiftGoals = goalRes.goals;
    if (goalRes.bonusTips > 0) {
      this.saveData = {
        ...this.saveData,
        progression: {
          ...this.saveData.progression,
          tipsBalance: this.saveData.progression.tipsBalance + goalRes.bonusTips,
        },
      };
    }

    if (result.cleared) {
      this.audio.playShiftClear();
      this.haptics.clear();
      this.analytics.track('shift_clear', {
        mode: snap.mode,
        shift: result.shiftId,
        stars: result.stars,
      });

      if (snap.mode === 'OVERTIME') {
        const wavesDone = this.overtimeWaveCount + 1;
        this.saveData = {
          ...this.saveData,
          progression: {
            ...this.saveData.progression,
            overtimeBestWaves: Math.max(this.saveData.progression.overtimeBestWaves, wavesDone),
            overtimeBestTips: Math.max(this.saveData.progression.overtimeBestTips, this.overtimeTipsBank),
            tipsBalance: this.saveData.progression.tipsBalance + this.overtimeTipsBank,
          },
        };
        this.showToast(this.i18n.t('toast.clockedOut', { tips: this.overtimeTipsBank }));
        this.analytics.track('overtime_clockout', { waves: wavesDone, tips: this.overtimeTipsBank });
      }

      if (snap.mode === 'DAILY') {
        const dailyRes = this.timeService.applyDailyCompletion(this.saveData.daily, nowMs);
        this.saveData = {
          ...this.saveData,
          daily: dailyRes.nextDaily,
          progression: {
            ...this.saveData.progression,
            tipsBalance: this.saveData.progression.tipsBalance + 350,
          },
          stats: {
            ...this.saveData.stats,
            dailyCompletions: this.saveData.stats.dailyCompletions + 1,
          },
        };
        this.analytics.track('daily_complete', { streak: dailyRes.nextDaily.currentStreak });
        if (dailyRes.shieldUsed) this.showToast(this.i18n.t('toast.shieldUsed'));
        else if (dailyRes.shieldEarned) this.showToast(this.i18n.t('toast.shieldEarned'));
      }

      if (applied.newlyUnlockedAchievements.length > 0) {
        const id = applied.newlyUnlockedAchievements[0];
        if (id) {
          this.showToast(this.i18n.t('toast.achievement', { title: this.i18n.t(`ach.${id}.title`) }));
        }
      } else if (goalRes.newlyClaimed.length > 0) {
        this.showToast(this.i18n.t('toast.goalComplete', { tips: goalRes.bonusTips }));
      }
    } else {
      this.analytics.track('shift_fired', { mode: snap.mode, shift: result.shiftId });
      if (snap.mode === 'OVERTIME' && this.overtimeTipsBank > 0) {
        const kept = Math.floor(this.overtimeTipsBank * 0.5);
        this.saveData = {
          ...this.saveData,
          progression: {
            ...this.saveData.progression,
            tipsBalance: this.saveData.progression.tipsBalance + kept,
          },
        };
      }
    }

    this.saveManager.save(this.saveData);
    this.syncOverlays();
  }

  private triggerInstantRetry(): void {
    if (this.retryUnlockTimer !== null) window.clearTimeout(this.retryUnlockTimer);
    this.input.resetActivePointer();
    this.audio.playUiClick();
    this.haptics.tap();
    this.analytics.track('shift_retry', { shift: this.controller.getCurrentShift().id });
    this.retryUnlockTimer = window.setTimeout(() => {
      this.retryUnlockTimer = null;
      this.particles.clear();
      this.ragdolls.clear();
      this.feedback.reset();
      this.vipSortedInShift = 0;
      this.bouncedInShift = 0;
      if (this.controller.getMode() === 'OVERTIME') {
        this.startOvertimeRun();
      } else {
        this.controller.retryCurrentShift();
      }
      this.syncOverlays();
    }, BALANCE.timers.instantRetryMs);
  }

  private changeLanguage(lang: LocaleCode): void {
    this.i18n.setLocale(lang);
    this.i18n.applyToDocument();
    this.saveData = {
      ...this.saveData,
      settings: { ...this.saveData.settings, language: lang },
    };
    this.saveManager.save(this.saveData);
    this.analytics.track('language_change', { lang });
    this.applyLocalizedStaticLabels();
    this.syncOverlays();
  }

  private toggleSetting(
    key:
      | 'sfxEnabled'
      | 'musicEnabled'
      | 'hapticsEnabled'
      | 'reducedMotion'
      | 'highContrastColorblind'
      | 'analyticsConsent',
  ): void {
    const nextVal = !this.saveData.settings[key];
    this.saveData = {
      ...this.saveData,
      settings: { ...this.saveData.settings, [key]: nextVal },
    };
    this.saveManager.save(this.saveData);
    this.applySettingsToSubsystems();
    this.syncOverlays();
  }

  private resetAllProgress(): void {
    this.analytics.track('progress_reset');
    this.saveData = this.saveManager.reset();
    this.shiftGoals = createShiftGoals(this.timeService.nowUtcMs() >>> 0);
    this.i18n.setLocale(this.saveData.settings.language);
    this.i18n.applyToDocument();
    this.applySettingsToSubsystems();
    this.applyLocalizedStaticLabels();
    this.activeMenuSubScreen = 'none';
    this.showToast(this.i18n.t('toast.progressReset'));
    this.syncOverlays();
  }

  private applySettingsToSubsystems(): void {
    const s = this.saveData.settings;
    this.audio.setSfxEnabled(s.sfxEnabled);
    this.audio.setMusicEnabled(s.musicEnabled);
    this.haptics.setEnabled(s.hapticsEnabled);
    this.feedback.setReducedMotion(s.reducedMotion);
    this.ragdolls.setReducedMotion(s.reducedMotion);
    this.analytics.setConsent(s.analyticsConsent);

    this.renderer.setCosmetics(
      this.saveData.cosmetics.equippedRopeId,
      this.saveData.cosmetics.equippedStampId,
      this.saveData.cosmetics.equippedTrailId,
      this.saveData.cosmetics.equippedThemeId,
    );
    this.renderer.setAccessibility({
      highContrastColorblind: s.highContrastColorblind,
      reducedMotion: s.reducedMotion,
    });

    this.btnSound.textContent = s.sfxEnabled ? '🔊' : '🔇';
    this.btnSound.classList.toggle('is-off', !s.sfxEnabled);
    this.btnHaptics.classList.toggle('is-off', !s.hapticsEnabled);
  }

  private applyLocalizedStaticLabels(): void {
    const elements = this.root.querySelectorAll<HTMLElement>('[data-i18n]');
    for (const el of elements) {
      const key = el.dataset.i18n;
      if (key) el.textContent = this.i18n.t(key);
    }
    this.btnSound.title = this.i18n.t('hud.soundToggle');
    this.btnHaptics.title = this.i18n.t('hud.hapticsToggle');
    this.btnPause.title = this.i18n.t('hud.pause');
    this.errorBoundary.render(this.i18n);
  }

  private renderClubsModal(): void {
    this.clubTabs.innerHTML = CLUB_META.map(
      (c) => `
        <button type="button" class="btn-secondary" style="padding:6px; min-height:34px; font-size:11px; ${
          this.selectedClub === c.clubIndex ? `border-color:${c.accentColor}; color:${c.accentColor};` : ''
        }" data-select-club="${c.clubIndex}">${this.i18n.t('clubs.tab', { n: c.clubIndex })}</button>
      `,
    ).join('');

    const startIdx = CLUB_META.filter((c) => c.clubIndex < this.selectedClub).reduce(
      (sum, c) => sum + c.shiftCount,
      0,
    );
    const meta = CLUB_META.find((c) => c.clubIndex === this.selectedClub);
    const count = meta?.shiftCount ?? 12;

    let cells = '';
    for (let i = 0; i < count; i++) {
      const globalIdx = startIdx + i;
      const shift = this.careerShifts[globalIdx];
      if (!shift) continue;
      const unlocked = globalIdx <= this.saveData.progression.highestUnlockedShiftIndex;
      const rec = this.saveData.progression.shiftRecords[shift.id];
      const starsStr = rec && rec.stars > 0 ? '★'.repeat(rec.stars) : '☆☆☆';
      cells += `
        <button type="button" class="vault-cell ${unlocked ? '' : 'locked'} ${
          rec?.perfect ? 'perfect' : ''
        }" ${unlocked ? '' : 'disabled'} data-launch-shift="${globalIdx}">
          <span>${shift.isBoss ? '👑 ' : ''}${this.i18n.formatNumber(i + 1)}</span>
          <span class="vault-cell-stars">${unlocked ? starsStr : '🔒'}</span>
        </button>
      `;
    }
    this.shiftGrid.innerHTML = cells;
  }

  private renderLockerModal(): void {
    const rank = computeMasteryRank(this.saveData.progression.xp);
    this.lockerRank.innerHTML = `
      <span>${this.i18n.t('menu.statsRank', { level: rank.level, title: rank.title })}</span>
      <span class="gold">💵 ${this.i18n.formatNumber(this.saveData.progression.tipsBalance)}</span>
    `;

    if (this.activeLockerTab === 'cosmetics') {
      this.lockerList.innerHTML = COSMETICS.map((item) => {
        const unlocked = this.saveData.cosmetics.unlockedIds.includes(item.id);
        const equipped =
          this.saveData.cosmetics.equippedRopeId === item.id ||
          this.saveData.cosmetics.equippedStampId === item.id ||
          this.saveData.cosmetics.equippedTrailId === item.id ||
          this.saveData.cosmetics.equippedThemeId === item.id;
        const btnLabel = equipped
          ? this.i18n.t('locker.equipped')
          : unlocked
            ? this.i18n.t('locker.equip')
            : this.i18n.t('locker.buy', { price: item.priceTips });
        return `
          <div class="list-item ${unlocked ? 'unlocked' : ''}">
            <div>
              <span class="swatch" style="background:${item.primaryColor}"></span>
              <strong>${this.i18n.t(`cosmetic.${item.id}`)}</strong>
              <small>${this.i18n.t(`locker.category.${item.category}`)}</small>
            </div>
            <button type="button" class="btn-secondary toggle-pill ${equipped ? 'is-on' : ''}" ${
              equipped ? 'disabled' : ''
            } data-cosmetic-id="${item.id}">${btnLabel}</button>
          </div>
        `;
      }).join('');
    } else {
      const goalsHtml = this.shiftGoals
        .map(
          (g) => `
          <div class="list-item ${g.claimed ? 'unlocked' : ''}">
            <div>
              <strong>${this.i18n.t(`goal.${g.id}`)}</strong>
              <small>${this.i18n.t('locker.goalSub', { reward: g.rewardTips })}</small>
            </div>
            <span class="cyan">${this.i18n.formatNumber(g.progress)}/${this.i18n.formatNumber(g.target)}</span>
          </div>
        `,
        )
        .join('');

      const achHtml = ACHIEVEMENTS.map((a) => {
        const done = this.saveData.achievements[a.id] !== undefined;
        return `
          <div class="list-item ${done ? 'unlocked' : ''}">
            <div>
              <strong>${done ? '🏆 ' : '⬜ '}${this.i18n.t(`ach.${a.id}.title`)}</strong>
              <small>${this.i18n.t(`ach.${a.id}.desc`)}</small>
            </div>
            <span class="${done ? 'cyan' : ''}">+${this.i18n.formatNumber(a.rewardTips)} 💵</span>
          </div>
        `;
      }).join('');
      this.lockerList.innerHTML = goalsHtml + achHtml;
    }
  }

  private syncHud(snap: ReturnType<ShiftController['getSnapshot']>): void {
    const idxStr = this.i18n.formatNumber(String(snap.shiftIndex + 1).padStart(2, '0'));
    const totalStr = this.i18n.formatNumber(String(snap.totalShifts).padStart(2, '0'));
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
        ? this.i18n.t(key, { n: this.i18n.formatNumber(this.overtimeWaveCount + 1) })
        : this.i18n.t(key, { n: idxStr, total: totalStr });

    this.hudHearts.textContent =
      '♥'.repeat(snap.heartsRemaining) + '♡'.repeat(snap.maxHearts - snap.heartsRemaining);

    const active = snap.state !== 'MENU';
    this.hudSubRow.style.opacity = active ? '1' : '0';
    this.hudFever.textContent = `${this.i18n.formatNumber(snap.feverMultiplier)}x (${this.i18n.formatNumber(snap.combo)})`;
    this.hudTips.textContent = `${this.i18n.formatNumber(snap.shiftTips)} 💵`;
  }

  private syncOverlays(): void {
    const snap = this.controller.getSnapshot();
    const s = snap.state;
    const isMenu = s === 'MENU';

    this.screenMenu.classList.toggle('hidden', !isMenu || this.activeMenuSubScreen !== 'none');
    this.screenClubs.classList.toggle('hidden', !isMenu || this.activeMenuSubScreen !== 'clubs');
    this.screenLocker.classList.toggle('hidden', !isMenu || this.activeMenuSubScreen !== 'locker');
    this.screenSettings.classList.toggle(
      'hidden',
      !isMenu || this.activeMenuSubScreen !== 'settings',
    );
    this.screenPause.classList.toggle('hidden', s !== 'PAUSED');
    this.screenResult.classList.toggle('hidden', s !== 'SHIFT_CLEAR' && s !== 'SHIFT_FIRED');
    this.screenWaveChoice.classList.toggle('hidden', s !== 'WAVE_CHOICE');

    this.btnPause.disabled =
      s === 'MENU' || s === 'SHIFT_CLEAR' || s === 'SHIFT_FIRED' || s === 'WAVE_CHOICE';
    this.btnPause.style.opacity = this.btnPause.disabled ? '0.35' : '1';

    if (isMenu) {
      const rank = computeMasteryRank(this.saveData.progression.xp);
      const stars = countTotalCareerStars(this.saveData);
      const todayUtc = this.timeService.getTodayUtcDate();
      const dailyDone = this.saveData.daily.completedUtcDates.includes(todayUtc);
      const overtimeUnlocked = this.saveData.progression.highestUnlockedShiftIndex >= 10;

      this.menuStats.innerHTML = `
        <span class="cyan">${this.i18n.t('menu.statsRank', { level: rank.level, title: rank.title })}</span>
        <span>★ ${this.i18n.formatNumber(stars)}</span>
        <span class="gold">💵 ${this.i18n.formatNumber(this.saveData.progression.tipsBalance)}</span>
        <span>🔥 ${this.i18n.formatNumber(this.saveData.daily.currentStreak)} (🛡${this.i18n.formatNumber(this.saveData.daily.streakShields)})</span>
      `;
      this.btnDaily.textContent = this.i18n.t(
        dailyDone ? 'menu.dailyDone' : 'menu.daily',
        { date: todayUtc },
      );
      this.btnOvertime.disabled = !overtimeUnlocked;
      this.btnOvertime.textContent = overtimeUnlocked
        ? this.i18n.t('menu.overtime', { best: this.saveData.progression.overtimeBestWaves })
        : this.i18n.t('menu.overtimeLocked', {
            progress: Math.min(10, this.saveData.progression.highestUnlockedShiftIndex),
          });

      if (this.activeMenuSubScreen === 'clubs') this.renderClubsModal();
      if (this.activeMenuSubScreen === 'locker') this.renderLockerModal();
      if (this.activeMenuSubScreen === 'settings') {
        this.settingsModal.render(this.saveData, this.i18n);
      }
    }

    if (s === 'WAVE_CHOICE') {
      const nextWave = this.overtimeWaveCount + 2;
      this.overtimeSummary.textContent = this.i18n.t('overtime.summary', {
        tips: this.overtimeTipsBank + snap.shiftTips,
        waves: this.overtimeWaveCount + 1,
        next: nextWave,
      });
      const nextBtn = this.screenWaveChoice.querySelector<HTMLButtonElement>('[data-action="overtime-next"]');
      if (nextBtn) {
        nextBtn.textContent = this.i18n.t('overtime.nextWave', { next: nextWave });
      }
    }

    if ((s === 'SHIFT_CLEAR' || s === 'SHIFT_FIRED') && snap.lastResult) {
      const r = snap.lastResult;
      this.resultTitle.textContent = this.i18n.t(r.cleared ? 'result.cleared' : 'result.fired');
      this.resultTitle.className = `result-title ${r.cleared ? 'win' : 'fail'}`;
      this.resultStars.textContent = '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars);
      this.perfectBadge.classList.toggle('hidden', !r.perfectShift);

      const headlineKey = selectTabloidHeadlineKey(r.cleared, r.perfectShift, r.lastDisaster);
      this.resultHeadline.textContent = this.i18n.t(headlineKey);

      this.resultLines.innerHTML = `
        <span>${this.i18n.t('result.tipsEarned')}</span><span class="val">+${this.i18n.formatNumber(r.totalTips)} 💵</span>
        <span>${this.i18n.t('result.correctGuests')}</span><span class="val">${this.i18n.formatNumber(r.correctCount)}</span>
        <span>${this.i18n.t('result.maxCombo')}</span><span class="val">${this.i18n.formatNumber(r.maxCombo)}x</span>
        <span>${this.i18n.t('result.mistakes')}</span><span class="val">${this.i18n.formatNumber(r.mistakeCount)}</span>
      `;

      const hasNext = snap.mode === 'CAREER' && snap.shiftIndex + 1 < snap.totalShifts;
      this.btnResultNext.classList.toggle('hidden', !r.cleared);
      this.btnResultNext.textContent = this.i18n.t(
        hasNext ? 'result.nextShift' : 'result.playAgain',
      );
      this.btnResultRetry.classList.toggle('hidden', r.cleared);
      this.btnResultAssist.classList.toggle('hidden', r.cleared || !snap.assistAvailable);
    }
  }

  private showToast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('hidden');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
      this.toastTimer = null;
    }, 2600);
  }
}
