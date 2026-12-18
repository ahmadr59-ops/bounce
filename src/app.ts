import { BALANCE } from './config/balance.config';
import { findCosmeticById } from './config/cosmetics.data';
import { generateDailyShift } from './core/generator/daily-generator';
import { generateOvertimeWave, getCareerShifts } from './core/generator/shift-generator';
import {
  applyShiftResultToSave,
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
import { ClubsModalView } from './ui/clubs-modal';
import { ErrorBoundaryView } from './ui/error-boundary';
import { HudView } from './ui/hud-view';
import { LockerModalView } from './ui/locker-modal';
import { MenuView } from './ui/menu-view';
import { ResultsView } from './ui/results-view';
import { SettingsModalView } from './ui/settings-modal';
import { buildShellTemplate } from './ui/shell-template';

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

  private readonly hudView: HudView;
  private readonly menuView: MenuView;
  private readonly clubsModal: ClubsModalView;
  private readonly lockerModal: LockerModalView;
  private readonly resultsView: ResultsView;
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
  private prevFeverMult = 1;
  private lastViewportSize: { width: number; height: number };

  private retryUnlockTimer: number | null = null;
  private toastTimer: number | null = null;
  private disposed = false;

  private readonly canvas: HTMLCanvasElement;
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

    this.root.innerHTML = buildShellTemplate();

    this.canvas = requireEl<HTMLCanvasElement>(root, '.game-canvas');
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
    this.toastEl = requireEl<HTMLElement>(root, '[data-toast]');

    this.hudView = new HudView(root);
    this.menuView = new MenuView(root);
    this.clubsModal = new ClubsModalView(root);
    this.lockerModal = new LockerModalView(root);
    this.resultsView = new ResultsView(root);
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
          this.feedback.addDirectionalShake(-1, 0, 0.28);
          this.audio.playBounceYeet();
          this.haptics.bounce();
        } else if (dir === 'RIGHT') {
          this.particles.spawnAdmitBurst(290, 440, '#14f1d9');
          this.feedback.addDirectionalShake(1, 0, 0.22);
          this.audio.playAdmit(combo);
          this.haptics.admit();
        } else {
          this.vipSortedInShift += 1;
          this.particles.spawnVipConfetti(200, 310);
          this.feedback.addDirectionalShake(0, -1, 0.42);
          this.feedback.triggerHitstop(BALANCE.feel.hitstopVipMs);
          this.feedback.punchZoom(0.022);
          this.feedback.triggerFlash('#ffd166', 0.14);
          this.audio.playVipFanfare();
          this.haptics.vip();
        }

        const patienceLeft = 1 - outcome.reactionMs / Math.max(1, guest.patienceDurationMs);
        const isClutch = patienceLeft <= BALANCE.feel.clutchPatienceThreshold;
        if (isClutch) {
          this.particles.spawnClutchBurst(BALANCE.playfield.cardAnchorX, BALANCE.playfield.cardAnchorY, '#ffd166');
          this.particles.spawnPopup(200, 322, 'CLUTCH!', '#ffd166', 1.16);
          this.feedback.triggerHitstop(BALANCE.feel.hitstopClutchMs);
          this.feedback.punchZoom(0.018);
          this.audio.playClutchSave(combo);
          this.haptics.clutchSave();
        }

        if (feverMult > this.prevFeverMult) {
          this.particles.spawnFeverUpBurst(200, 468);
          this.feedback.punchZoom(0.024);
          this.audio.playFeverUp(feverMult);
          this.haptics.feverUp();
        }
        this.prevFeverMult = feverMult;

        this.feedback.triggerCardSpawn();
        const popX = 200 + ((combo % 3) - 1) * 24;
        const popY = 356 - (combo % 2) * 18;
        this.particles.spawnPopup(
          popX,
          popY,
          `+${outcome.tipsEarned}${feverMult > 1 ? ` (${feverMult}x!)` : ''}`,
          dir === 'UP' ? '#ffd166' : '#14f1d9',
          feverMult >= 3 ? 1.2 : 1,
        );
        this.audio.setShiftMusicState(true, feverMult);
      },
      onMistake: (guest, outcome) => {
        const dir = outcome.action === 'TIMEOUT' ? 'LEFT' : outcome.action;
        const dx = dir === 'LEFT' ? -1 : dir === 'RIGHT' ? 1 : 0;
        const dy = dir === 'UP' ? -1 : 0;
        this.ragdolls.launch(
          guest.traits,
          BALANCE.playfield.cardAnchorX,
          BALANCE.playfield.cardAnchorY,
          dir,
          '#ff3b6b',
        );
        this.particles.spawnMistakeBurst(200, 185);
        this.feedback.addDirectionalShake(dx, dy, 0.85);
        this.feedback.triggerHitstop(BALANCE.feel.hitstopMistakeMs);
        this.feedback.punchZoom(-0.026);
        this.feedback.triggerFlash('#ff3b6b', 0.35);
        this.prevFeverMult = 1;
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
      onCommitThresholdCrossed: (dir) => {
        this.audio.playCommitTick(dir);
        this.haptics.commitTick();
        this.feedback.punchZoom(0.008);
      },
      onDragReleaseCancel: (lastDx, lastDy) => {
        this.feedback.triggerDragSnapback(lastDx, lastDy);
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
      onFixedStep: (dtSec) => {
        if (!this.feedback.isHitstopped()) {
          this.controller.stepFixed(dtSec);
        }
      },
      onRender: (frameDtSec) => {
        const hitstopped = this.feedback.isHitstopped();
        this.particles.update(frameDtSec);
        if (!hitstopped) {
          this.ragdolls.update(frameDtSec);
        }
        const snap = this.controller.getSnapshot();
        const drag = this.input.getDragPreview();
        const tensionZoom =
          snap.state === 'QUEUE_ACTIVE'
            ? (drag.committed ? 0.018 : 0) +
              (snap.patienceRatio < 0.28 ? 0.014 : 0) +
              (snap.feverMultiplier >= 3 ? 0.012 : 0)
            : 0;
        const leadX = drag.active ? drag.dx * BALANCE.feel.cameraLeadFactorX : 0;
        const leadY = drag.active ? drag.dy * BALANCE.feel.cameraLeadFactorY : 0;
        this.feedback.setCameraTargets(leadX, leadY, 1 + tensionZoom);

        const tension01 =
          snap.state === 'MENU'
            ? 0
            : Math.min(
                1,
                (1 - snap.patienceRatio) * 0.55 +
                  ((snap.feverMultiplier - 1) / 3) * 0.3 +
                  (snap.heartsRemaining === 1 ? 0.25 : 0),
              );
        this.audio.setAmbientTension(tension01);

        const fb = this.feedback.update(frameDtSec);
        this.renderer.render(
          snap,
          fb,
          this.particles,
          this.ragdolls,
          drag,
          frameDtSec,
        );
        this.hudView.sync(snap, this.overtimeWaveCount, this.i18n);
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
      this.clubsModal.render(this.selectedClub, this.careerShifts, this.saveData, this.i18n);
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
      this.lockerModal.render(this.activeLockerTab, this.saveData, this.shiftGoals, this.i18n);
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
        this.lockerModal.render(this.activeLockerTab, this.saveData, this.shiftGoals, this.i18n);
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
    this.prevFeverMult = 1;
    this.feedback.triggerCardSpawn();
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

  private handleStateChange(from: ShiftState, to: ShiftState): void {
    const activeInShift =
      to === 'RULE_ANNOUNCE' || to === 'QUEUE_ACTIVE' || to === 'FLASHBACK_FEEDBACK';
    this.audio.setShiftMusicState(activeInShift, this.controller.getSnapshot().feverMultiplier);
    if (to === 'QUEUE_ACTIVE' && from !== 'PAUSED') {
      this.feedback.triggerCardSpawn();
    }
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
      this.particles.spawnShiftClearFinale();
      this.feedback.punchZoom(0.024);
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
    if (this.retryUnlockTimer !== null) {
      window.clearTimeout(this.retryUnlockTimer);
      this.retryUnlockTimer = null;
    }
    this.input.resetActivePointer();
    this.audio.playUiClick();
    this.haptics.tap();
    this.analytics.track('shift_retry', { shift: this.controller.getCurrentShift().id });

    this.particles.clear();
    this.ragdolls.clear();
    this.feedback.reset();
    this.feedback.triggerRetrySweep();
    this.feedback.triggerCardSpawn();
    this.vipSortedInShift = 0;
    this.bouncedInShift = 0;
    this.prevFeverMult = 1;
    if (this.controller.getMode() === 'OVERTIME') {
      this.startOvertimeRun();
    } else {
      this.controller.retryCurrentShift();
    }
    this.syncOverlays();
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

    this.hudView.syncControlButtons(s.sfxEnabled, s.hapticsEnabled, this.i18n);
  }

  private applyLocalizedStaticLabels(): void {
    const elements = this.root.querySelectorAll<HTMLElement>('[data-i18n]');
    for (const el of elements) {
      const key = el.dataset.i18n;
      if (key) el.textContent = this.i18n.t(key);
    }
    this.hudView.syncControlButtons(
      this.saveData.settings.sfxEnabled,
      this.saveData.settings.hapticsEnabled,
      this.i18n,
    );
    this.errorBoundary.render(this.i18n);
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

    this.hudView.setPauseEnabled(
      !(s === 'MENU' || s === 'SHIFT_CLEAR' || s === 'SHIFT_FIRED' || s === 'WAVE_CHOICE'),
    );

    if (isMenu) {
      this.menuView.render(this.saveData, this.timeService.getTodayUtcDate(), this.i18n);
      if (this.activeMenuSubScreen === 'clubs') {
        this.clubsModal.render(this.selectedClub, this.careerShifts, this.saveData, this.i18n);
      }
      if (this.activeMenuSubScreen === 'locker') {
        this.lockerModal.render(this.activeLockerTab, this.saveData, this.shiftGoals, this.i18n);
      }
      if (this.activeMenuSubScreen === 'settings') {
        this.settingsModal.render(this.saveData, this.i18n);
      }
    }

    if (s === 'WAVE_CHOICE') {
      this.resultsView.renderWaveChoice(
        this.overtimeTipsBank,
        this.overtimeWaveCount,
        snap,
        this.i18n,
      );
    }

    if (s === 'SHIFT_CLEAR' || s === 'SHIFT_FIRED') {
      this.resultsView.renderShiftResult(snap, this.i18n);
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
