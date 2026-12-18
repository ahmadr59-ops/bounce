import { BALANCE } from '../config/balance.config';
import { findCosmeticById } from '../config/cosmetics.data';
import type { ShiftSnapshot } from '../core/simulation/shift-controller';
import type {
  CosmeticItem,
  GuestTraits,
  RuleInstruction,
  SwipeDirection,
  TraitId,
} from '../core/types';
import type { FeedbackState } from './feedback';
import type { ParticlePool } from './particles';
import type { FlyingGuestPool } from './ragdoll';
import type { DragPreviewState } from './swipe-input';

export interface BounceCosmeticStyle {
  readonly rope: CosmeticItem;
  readonly stamp: CosmeticItem;
  readonly trail: CosmeticItem;
  readonly theme: CosmeticItem;
}

export class GameRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private staticLayer: HTMLCanvasElement | null = null;
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private cssWidth = 400;
  private cssHeight = 700;
  private dpr = 1;
  private animTimeSec = 0;
  private highContrastColorblind = false;
  private reducedMotion = false;

  private style: BounceCosmeticStyle = {
    rope: findCosmeticById('rope_velvet')!,
    stamp: findCosmeticById('stamp_classic')!,
    trail: findCosmeticById('trail_spark')!,
    theme: findCosmeticById('theme_neon_alley')!,
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('2D canvas context unavailable.');
    }
    this.ctx = context;
    this.resize();
  }

  public setCosmetics(
    ropeId: string,
    stampId: string,
    trailId: string,
    themeId: string,
  ): void {
    const nextRope = findCosmeticById(ropeId) ?? this.style.rope;
    const nextStamp = findCosmeticById(stampId) ?? this.style.stamp;
    const nextTrail = findCosmeticById(trailId) ?? this.style.trail;
    const nextTheme = findCosmeticById(themeId) ?? this.style.theme;
    const themeChanged = nextTheme.id !== this.style.theme.id;
    this.style = { rope: nextRope, stamp: nextStamp, trail: nextTrail, theme: nextTheme };
    if (themeChanged) this.rebuildStaticLayer();
  }

  public setAccessibility(opts: {
    readonly highContrastColorblind: boolean;
    readonly reducedMotion: boolean;
  }): void {
    const hcChanged = this.highContrastColorblind !== opts.highContrastColorblind;
    this.highContrastColorblind = opts.highContrastColorblind;
    this.reducedMotion = opts.reducedMotion;
    if (hcChanged) this.rebuildStaticLayer();
  }

  public resize(): number {
    const rect = this.canvas.getBoundingClientRect();
    this.cssWidth = Math.max(240, rect.width || window.innerWidth);
    this.cssHeight = Math.max(360, rect.height || window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, BALANCE.renderer.maxDpr);

    this.canvas.width = Math.round(this.cssWidth * this.dpr);
    this.canvas.height = Math.round(this.cssHeight * this.dpr);

    const scaleX = this.cssWidth / BALANCE.playfield.logicalWidth;
    const scaleY = this.cssHeight / BALANCE.playfield.logicalHeight;
    this.scale = Math.min(scaleX, scaleY);
    this.offsetX = (this.cssWidth - BALANCE.playfield.logicalWidth * this.scale) * 0.5;
    this.offsetY = (this.cssHeight - BALANCE.playfield.logicalHeight * this.scale) * 0.5;

    this.rebuildStaticLayer();
    return this.scale;
  }

  public getScale(): number {
    return this.scale;
  }

  public render(
    snapshot: ShiftSnapshot,
    feedback: FeedbackState,
    particles: ParticlePool,
    ragdolls: FlyingGuestPool,
    drag: DragPreviewState,
    frameDtSec: number,
  ): void {
    this.animTimeSec += frameDtSec;
    const ctx = this.ctx;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = this.style.theme.bgBottom ?? '#080612';
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

    ctx.save();
    ctx.translate(this.offsetX + feedback.shakeX, this.offsetY + feedback.shakeY);
    ctx.scale(this.scale, this.scale);

    ctx.beginPath();
    ctx.rect(0, 0, BALANCE.playfield.logicalWidth, BALANCE.playfield.logicalHeight);
    ctx.clip();

    // 1. Club backdrop
    if (this.staticLayer) {
      ctx.drawImage(
        this.staticLayer,
        0,
        0,
        BALANCE.playfield.logicalWidth,
        BALANCE.playfield.logicalHeight,
      );
    }

    // Blind Pause Curtain hides all gameplay information to prevent pause-cheating
    if (snapshot.blindPaused) {
      this.renderBlindPauseCurtain();
      ctx.restore();
      return;
    }

    // 2. Club Window (DJ & Fever lights + Comedy Disaster reaction)
    this.renderClubWindow(snapshot);

    // 3. Three spatial gates (LEFT Bounce, RIGHT Admit, TOP VIP)
    this.renderDirectionalGates(drag);

    // 4. Upcoming guest preview in line + Velvet Rope
    if (snapshot.nextGuest && snapshot.state !== 'MENU') {
      ctx.save();
      ctx.globalAlpha = 0.5;
      this.drawGuestCharacter(snapshot.nextGuest.traits, 200, 610, 0.55, 0);
      ctx.restore();
    }
    this.renderVelvetRope();

    // 5. Flying ragdoll guests
    for (const fg of ragdolls.getActive()) {
      ctx.save();
      ctx.globalAlpha = fg.alpha;
      this.drawGuestCharacter(fg.traits, fg.x, fg.y, fg.scale, fg.angle);
      ctx.restore();
    }

    // 6. Active Guest Card + Patience Ring + Live Drag Preview Stamp
    if (snapshot.currentGuest && snapshot.state !== 'MENU') {
      const gx = BALANCE.playfield.cardAnchorX + (drag.active ? drag.dx * 0.9 : 0);
      const gy = BALANCE.playfield.cardAnchorY + (drag.active ? drag.dy * 0.9 : 0);
      const bob = this.reducedMotion ? 0 : Math.sin(this.animTimeSec * 4.5) * 3;
      this.renderPatienceRing(gx, gy + bob, snapshot.patienceRatio);
      this.drawGuestCharacter(snapshot.currentGuest.traits, gx, gy + bob, 1, drag.tiltRad);

      if (drag.active && drag.direction !== null) {
        this.renderDragStamp(gx, gy - 82, drag.direction, drag.committed, drag.ratio);
      }

      if (
        snapshot.currentGuest.onboardingHint &&
        snapshot.state === 'QUEUE_ACTIVE' &&
        !drag.active
      ) {
        this.renderOnboardingHint(snapshot.currentGuest.onboardingHint);
      }
    }

    // 7. Wordless Iconographic Rule Speech Bubble (RULE_ANNOUNCE)
    if (snapshot.state === 'RULE_ANNOUNCE' && snapshot.announcedRule) {
      this.renderRuleBubble(snapshot.announcedRule);
    }

    // 8. 0.9s Comedy Thought-Bubble Flashback (FLASHBACK_FEEDBACK)
    if (snapshot.state === 'FLASHBACK_FEEDBACK' && snapshot.flashbackOutcome) {
      this.renderFlashbackBubble(snapshot.flashbackOutcome);
    }

    // 9. Optional Career Dynamic Assist pocket note
    if (snapshot.assistActive && snapshot.state === 'QUEUE_ACTIVE') {
      this.renderAssistPocketNote(snapshot);
    }

    // 10. Particles & Popups
    particles.render(ctx);

    // 11. Screen flash
    if (feedback.flashColor && feedback.flashAlpha > 0.01) {
      ctx.fillStyle = feedback.flashColor;
      ctx.globalAlpha = feedback.flashAlpha;
      ctx.fillRect(0, 0, BALANCE.playfield.logicalWidth, BALANCE.playfield.logicalHeight);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private rebuildStaticLayer(): void {
    const offscreen = document.createElement('canvas');
    offscreen.width = BALANCE.playfield.logicalWidth * this.dpr;
    offscreen.height = BALANCE.playfield.logicalHeight * this.dpr;
    const octx = offscreen.getContext('2d');
    if (!octx) return;

    octx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const w = BALANCE.playfield.logicalWidth;
    const h = BALANCE.playfield.logicalHeight;

    const grad = octx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, this.highContrastColorblind ? '#000000' : (this.style.theme.bgTop ?? '#160b2e'));
    grad.addColorStop(1, this.highContrastColorblind ? '#050505' : (this.style.theme.bgBottom ?? '#080612'));
    octx.fillStyle = grad;
    octx.fillRect(0, 0, w, h);

    // Club exterior brick facade lines
    octx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    octx.lineWidth = 1;
    for (let y = 70; y < 340; y += 34) {
      octx.beginPath();
      octx.moveTo(0, y);
      octx.lineTo(w, y);
      octx.stroke();
    }

    // Sidewalk floor perspective
    octx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    octx.fillRect(0, 345, w, h - 345);

    this.staticLayer = offscreen;
  }

  private renderBlindPauseCurtain(): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#0c081a';
    ctx.fillRect(0, 0, BALANCE.playfield.logicalWidth, BALANCE.playfield.logicalHeight);
    ctx.strokeStyle = this.style.rope.primaryColor;
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, 360, 660);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('❚❚', 200, 350);
  }

  private renderClubWindow(snapshot: ShiftSnapshot): void {
    const ctx = this.ctx;
    const isDisaster = snapshot.state === 'FLASHBACK_FEEDBACK';
    const beatPulse = this.reducedMotion
      ? 0
      : Math.abs(Math.sin(this.animTimeSec * Math.PI * 2 * (1 + snapshot.feverMultiplier * 0.25)));

    ctx.save();
    // Window frame
    ctx.fillStyle = isDisaster ? '#3b0a18' : '#110c24';
    ctx.strokeStyle = isDisaster ? '#ff3366' : this.style.theme.primaryColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(78, 118, 244, 128, 18);
    ctx.fill();
    ctx.stroke();

    // Clip interior
    ctx.beginPath();
    ctx.roundRect(80, 120, 240, 124, 16);
    ctx.clip();

    // Disco spotlight beams (disabled in Reduced Motion)
    if (!this.reducedMotion && !isDisaster) {
      ctx.globalAlpha = 0.14 + beatPulse * 0.12;
      ctx.fillStyle = snapshot.feverMultiplier >= 3 ? '#ffd166' : this.style.theme.secondaryColor;
      ctx.beginPath();
      ctx.moveTo(140, 120);
      ctx.lineTo(95 + beatPulse * 35, 244);
      ctx.lineTo(175 + beatPulse * 35, 244);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = this.style.theme.primaryColor;
      ctx.beginPath();
      ctx.moveTo(260, 120);
      ctx.lineTo(220 - beatPulse * 30, 244);
      ctx.lineTo(305 - beatPulse * 30, 244);
      ctx.closePath();
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    // DJ Booth & Turntable
    ctx.fillStyle = '#1e1b38';
    ctx.fillRect(145, 206, 110, 38);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(176, 204, 10, 0, Math.PI * 2);
    ctx.arc(224, 204, 10, 0, Math.PI * 2);
    ctx.fill();

    // DJ head bobbing
    const djBob = this.reducedMotion ? 0 : beatPulse * -5;
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(200, 184 + djBob, 13, 0, Math.PI * 2);
    ctx.fill();
    // DJ headphones
    ctx.strokeStyle = this.style.theme.primaryColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(200, 184 + djBob, 15, Math.PI, 0);
    ctx.stroke();

    // Disaster comical reaction inside window!
    if (isDisaster && snapshot.flashbackOutcome) {
      ctx.fillStyle = 'rgba(255, 51, 102, 0.35)';
      ctx.fillRect(80, 120, 240, 124);
      ctx.font = '900 32px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const icon =
        snapshot.flashbackOutcome.disaster === 'DJ_SPILL'
          ? '☕💥'
          : snapshot.flashbackOutcome.disaster === 'SPEAKER_BLOWOUT'
            ? '🔊💥'
            : snapshot.flashbackOutcome.disaster === 'BALLOON_POP'
              ? '🎈💥'
              : '👑💢';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(icon, 200, 174);
    }

    ctx.restore();
  }

  private renderDirectionalGates(drag: DragPreviewState): void {
    const ctx = this.ctx;
    const activeDir = drag.active ? drag.direction : null;

    // LEFT Gate: BOUNCE OUT
    ctx.save();
    ctx.fillStyle = activeDir === 'LEFT' ? 'rgba(255, 51, 102, 0.28)' : 'rgba(255, 51, 102, 0.08)';
    ctx.strokeStyle = activeDir === 'LEFT' ? '#ff3366' : 'rgba(255, 51, 102, 0.4)';
    ctx.lineWidth = activeDir === 'LEFT' ? 3 : 1.5;
    ctx.beginPath();
    ctx.roundRect(10, 390, 56, 120, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff6b8b';
    ctx.font = '900 20px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('←', 38, 444);
    ctx.font = '800 10px Inter, system-ui, sans-serif';
    ctx.fillText('OUT', 38, 466);
    ctx.restore();

    // RIGHT Gate: ADMIT IN
    ctx.save();
    ctx.fillStyle = activeDir === 'RIGHT' ? 'rgba(0, 245, 212, 0.28)' : 'rgba(0, 245, 212, 0.08)';
    ctx.strokeStyle = activeDir === 'RIGHT' ? '#00f5d4' : 'rgba(0, 245, 212, 0.4)';
    ctx.lineWidth = activeDir === 'RIGHT' ? 3 : 1.5;
    ctx.beginPath();
    ctx.roundRect(334, 390, 56, 120, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#5eead4';
    ctx.font = '900 20px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('→', 362, 444);
    ctx.font = '800 10px Inter, system-ui, sans-serif';
    ctx.fillText('IN', 362, 466);
    ctx.restore();

    // TOP Gate: VIP LOUNGE
    ctx.save();
    ctx.fillStyle = activeDir === 'UP' ? 'rgba(255, 209, 102, 0.32)' : 'rgba(255, 209, 102, 0.1)';
    ctx.strokeStyle = activeDir === 'UP' ? '#ffd166' : 'rgba(255, 209, 102, 0.45)';
    ctx.lineWidth = activeDir === 'UP' ? 3 : 1.5;
    ctx.beginPath();
    ctx.roundRect(142, 266, 116, 42, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.font = '900 14px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('↑ VIP ★', 200, 292);
    ctx.restore();
  }

  private renderVelvetRope(): void {
    const ctx = this.ctx;
    ctx.save();
    // Stanchion posts
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(68, 524, 10, 50);
    ctx.fillRect(322, 524, 10, 50);
    ctx.beginPath();
    ctx.arc(73, 522, 8, 0, Math.PI * 2);
    ctx.arc(327, 522, 8, 0, Math.PI * 2);
    ctx.fill();

    // Draped Velvet Rope
    ctx.strokeStyle = this.style.rope.primaryColor;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(78, 534);
    ctx.quadraticCurveTo(200, 566, 322, 534);
    ctx.stroke();
    ctx.restore();
  }

  private renderPatienceRing(x: number, y: number, ratio: number): void {
    const ctx = this.ctx;
    ctx.save();
    const radius = 64;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();

    const color = ratio > 0.5 ? '#00f5d4' : ratio > 0.25 ? '#ffd166' : '#ff3366';
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();
    ctx.restore();
  }

  private renderDragStamp(
    x: number,
    y: number,
    dir: SwipeDirection,
    committed: boolean,
    ratio: number,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = 0.45 + ratio * 0.55;
    const text = dir === 'LEFT' ? 'BOUNCE!' : dir === 'RIGHT' ? 'ADMIT ✓' : 'VIP ★';
    const color =
      dir === 'LEFT'
        ? this.style.stamp.secondaryColor
        : dir === 'RIGHT'
          ? this.style.stamp.primaryColor
          : '#ffd166';

    ctx.translate(x, y);
    ctx.rotate(dir === 'LEFT' ? -0.14 : dir === 'RIGHT' ? 0.14 : 0);
    ctx.fillStyle = 'rgba(10, 8, 22, 0.88)';
    ctx.strokeStyle = color;
    ctx.lineWidth = committed ? 3.5 : 2;
    ctx.beginPath();
    ctx.roundRect(-62, -18, 124, 36, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = '900 16px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  private renderOnboardingHint(dir: SwipeDirection): void {
    const ctx = this.ctx;
    const t = this.reducedMotion ? 0.5 : (this.animTimeSec * 1.4) % 1;
    const x0 = 200;
    const y0 = 465;
    const dx = dir === 'LEFT' ? -95 : dir === 'RIGHT' ? 95 : 0;
    const dy = dir === 'UP' ? -95 : 0;

    ctx.save();
    ctx.globalAlpha = 0.85 * (1 - t * 0.35);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + dx, y0 + dy);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = dir === 'LEFT' ? '#ff3366' : dir === 'RIGHT' ? '#00f5d4' : '#ffd166';
    ctx.beginPath();
    ctx.arc(x0 + dx * t, y0 + dy * t, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  private renderRuleBubble(rule: RuleInstruction): void {
    const ctx = this.ctx;
    ctx.save();
    // Modal speech card over window
    ctx.fillStyle = '#fffdf7';
    ctx.strokeStyle = rule.type === 'REPLACE_RULE' ? '#f59e0b' : '#ff2e93';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(58, 128, 284, 126, 22);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (rule.type === 'BAN_TRAIT' && rule.targetTrait) {
      this.drawTraitBadge(rule.targetTrait, 140, 191, 1.35);
      ctx.fillStyle = '#ef4444';
      ctx.font = '900 30px Inter, system-ui, sans-serif';
      ctx.fillText('❌  ←', 252, 192);
    } else if (rule.type === 'REPLACE_RULE' && rule.replaceOldTrait && rule.targetTrait) {
      // Torn old rule on left, new rule on right!
      ctx.globalAlpha = 0.5;
      this.drawTraitBadge(rule.replaceOldTrait, 108, 191, 1.0);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(82, 165);
      ctx.lineTo(134, 217);
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 22px Inter, system-ui, sans-serif';
      ctx.fillText('✂️→', 175, 191);

      this.drawTraitBadge(rule.targetTrait, 240, 191, 1.15);
      ctx.fillStyle = '#ef4444';
      ctx.font = '900 24px Inter, system-ui, sans-serif';
      ctx.fillText('❌←', 302, 191);
    } else if (rule.type === 'VIP_NTH_GUEST') {
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 34px Inter, system-ui, sans-serif';
      ctx.fillText(`👣 ×${rule.countAhead ?? 3}`, 142, 191);
      ctx.fillStyle = '#d97706';
      ctx.font = '900 32px Inter, system-ui, sans-serif';
      ctx.fillText('→ ⭐ ↑', 260, 191);
    } else if (rule.type === 'VIP_CUE_TRAIT' && rule.targetTrait) {
      this.drawTraitBadge(rule.targetTrait, 140, 191, 1.35);
      ctx.fillStyle = '#d97706';
      ctx.font = '900 30px Inter, system-ui, sans-serif';
      ctx.fillText('→ ⭐ ↑', 252, 191);
    } else if (rule.type === 'SAFE_PASS_EXCEPTION' && rule.exceptionTrait) {
      this.drawTraitBadge(rule.exceptionTrait, 140, 191, 1.35);
      ctx.fillStyle = '#10b981';
      ctx.font = '900 30px Inter, system-ui, sans-serif';
      ctx.fillText('🛡️ ✓ →', 252, 191);
    }

    ctx.restore();
  }

  private renderFlashbackBubble(outcome: NonNullable<ShiftSnapshot['flashbackOutcome']>): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = '#1f0912';
    ctx.strokeStyle = '#ff3366';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(96, 260, 208, 86, 18);
    ctx.fill();
    ctx.stroke();

    if (outcome.culpritTrait) {
      this.drawTraitBadge(outcome.culpritTrait, 152, 303, 1.05);
    } else {
      ctx.fillStyle = '#ffd166';
      ctx.font = '900 26px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⭐', 152, 303);
    }

    const dirGlyph =
      outcome.expectedAction === 'LEFT'
        ? '❌ ←'
        : outcome.expectedAction === 'RIGHT'
          ? '✓ →'
          : '⭐ ↑';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 26px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(dirGlyph, 240, 303);
    ctx.restore();
  }

  private renderAssistPocketNote(snapshot: ShiftSnapshot): void {
    const bans = snapshot.activeRules.bannedTraits;
    if (bans.length === 0) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(14, 326, 62 + bans.length * 36, 46, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.font = '900 16px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('❌', 24, 349);
    for (let i = 0; i < bans.length; i++) {
      const t = bans[i];
      if (t) this.drawTraitBadge(t, 64 + i * 36, 349, 0.56);
    }
    ctx.restore();
  }

  /**
   * Silhouette-first procedural trait badge renderer (100% vector, zero emoji variance).
   */
  public drawTraitBadge(trait: TraitId, cx: number, cy: number, scale: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = this.highContrastColorblind ? '#ffffff' : '#64748b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (trait === 'prop:COFFEE') {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(-10, -6, 18, 18);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(10, 2, 5, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(-12, -10, 22, 4);
    } else if (trait === 'prop:BOOMBOX') {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-15, -8, 30, 18);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-7, 1, 5, 0, Math.PI * 2);
      ctx.arc(7, 1, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2;
      ctx.strokeRect(-7, -14, 14, 6);
    } else if (trait === 'prop:BALLOON') {
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(0, -4, 11, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.lineTo(0, 20);
      ctx.stroke();
    } else if (trait === 'prop:SKATEBOARD') {
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.roundRect(-16, -4, 32, 8, 4);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(-9, 7, 4, 0, Math.PI * 2);
      ctx.arc(9, 7, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (trait === 'prop:VIP_PASS') {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.roundRect(-13, -9, 26, 18, 4);
      ctx.fill();
      ctx.fillStyle = '#1e1b4b';
      ctx.font = '900 10px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('VIP', 0, 0);
    } else if (trait === 'head:CROWN') {
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(-14, 10);
      ctx.lineTo(-14, -8);
      ctx.lineTo(-6, 0);
      ctx.lineTo(0, -12);
      ctx.lineTo(6, 0);
      ctx.lineTo(14, -8);
      ctx.lineTo(14, 10);
      ctx.closePath();
      ctx.fill();
    } else if (trait === 'head:TOP_HAT') {
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(-16, 5, 32, 5);
      ctx.fillRect(-10, -13, 20, 18);
    } else if (trait === 'head:BEANIE') {
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(0, 4, 14, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, -12, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (trait === 'head:HORNS') {
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.moveTo(-14, 8);
      ctx.quadraticCurveTo(-18, -10, -6, -14);
      ctx.quadraticCurveTo(-8, -2, -4, 8);
      ctx.moveTo(14, 8);
      ctx.quadraticCurveTo(18, -10, 6, -14);
      ctx.quadraticCurveTo(8, -2, 4, 8);
      ctx.fill();
    } else if (trait === 'eye:SHADES') {
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.fillRect(-15, -5, 13, 9);
      ctx.fillRect(2, -5, 13, 9);
      ctx.strokeRect(-15, -5, 13, 9);
      ctx.strokeRect(2, -5, 13, 9);
    } else if (trait === 'eye:MONOCLE') {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -2, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(10, -2);
      ctx.lineTo(12, 16);
      ctx.stroke();
    } else if (trait === 'eye:STAR_GLASSES') {
      ctx.fillStyle = '#f472b6';
      ctx.font = '900 18px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★ ★', 0, 0);
    } else if (trait === 'eye:VR_VISOR') {
      ctx.fillStyle = '#00f5d4';
      ctx.beginPath();
      ctx.roundRect(-16, -7, 32, 14, 5);
      ctx.fill();
      ctx.fillStyle = '#042f2e';
      ctx.fillRect(-11, -3, 22, 6);
    }

    ctx.restore();
  }

  /**
   * Renders a full modular cartoon guest character by combining body, headwear, eyewear & prop.
   */
  public drawGuestCharacter(
    traits: GuestTraits,
    cx: number,
    cy: number,
    scale: number,
    angleRad: number,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angleRad);
    ctx.scale(scale, scale);

    const suitColor = `hsl(${traits.accentHue}, 68%, 48%)`;
    const headSkin = '#fde68a';
    const outline = this.highContrastColorblind ? '#ffffff' : '#090714';

    // 1. Body silhouette
    ctx.fillStyle = suitColor;
    ctx.strokeStyle = outline;
    ctx.lineWidth = this.highContrastColorblind ? 3.5 : 2.5;

    if (traits.body === 'BULKY') {
      ctx.beginPath();
      ctx.roundRect(-36, -6, 72, 64, 18);
      ctx.fill();
      ctx.stroke();
    } else if (traits.body === 'TALL') {
      ctx.beginPath();
      ctx.roundRect(-22, -14, 44, 74, 16);
      ctx.fill();
      ctx.stroke();
    } else if (traits.body === 'CAT') {
      // Cat ears & sleek suit
      ctx.beginPath();
      ctx.roundRect(-26, -4, 52, 62, 18);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(0, 26, 32, 34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 2. Head
    const headY = traits.body === 'TALL' ? -30 : -22;
    ctx.fillStyle = traits.body === 'CAT' ? '#cbd5e1' : headSkin;
    ctx.beginPath();
    ctx.arc(0, headY, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (traits.body === 'CAT') {
      ctx.beginPath();
      ctx.moveTo(-20, headY - 12);
      ctx.lineTo(-24, headY - 32);
      ctx.lineTo(-6, headY - 22);
      ctx.moveTo(20, headY - 12);
      ctx.lineTo(24, headY - 32);
      ctx.lineTo(6, headY - 22);
      ctx.fill();
      ctx.stroke();
    }

    // Eyes & Smile
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-8, headY - 2, 3.2, 0, Math.PI * 2);
    ctx.arc(8, headY - 2, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, headY + 6, 7, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    // 3. Eyewear
    if (traits.eyewear === 'SHADES') {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-19, headY - 8, 16, 10);
      ctx.fillRect(3, headY - 8, 16, 10);
      ctx.fillRect(-3, headY - 5, 6, 3);
    } else if (traits.eyewear === 'MONOCLE') {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(9, headY - 2, 8, 0, Math.PI * 2);
      ctx.stroke();
    } else if (traits.eyewear === 'STAR_GLASSES') {
      ctx.fillStyle = '#ec4899';
      ctx.font = '900 16px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', -9, headY - 2);
      ctx.fillText('★', 9, headY - 2);
    } else if (traits.eyewear === 'VR_VISOR') {
      ctx.fillStyle = '#00f5d4';
      ctx.beginPath();
      ctx.roundRect(-21, headY - 9, 42, 13, 5);
      ctx.fill();
      ctx.strokeStyle = '#042f2e';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // 4. Headwear
    if (traits.headwear === 'CROWN') {
      ctx.fillStyle = '#ffd166';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-16, headY - 20);
      ctx.lineTo(-16, headY - 38);
      ctx.lineTo(-7, headY - 29);
      ctx.lineTo(0, headY - 42);
      ctx.lineTo(7, headY - 29);
      ctx.lineTo(16, headY - 38);
      ctx.lineTo(16, headY - 20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (traits.headwear === 'TOP_HAT') {
      ctx.fillStyle = '#7c3aed';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.fillRect(-22, headY - 23, 44, 6);
      ctx.strokeRect(-22, headY - 23, 44, 6);
      ctx.fillRect(-13, headY - 47, 26, 24);
      ctx.strokeRect(-13, headY - 47, 26, 24);
    } else if (traits.headwear === 'BEANIE') {
      ctx.fillStyle = '#06b6d4';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, headY - 16, 20, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, headY - 38, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (traits.headwear === 'HORNS') {
      ctx.fillStyle = '#f43f5e';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-14, headY - 18);
      ctx.quadraticCurveTo(-24, headY - 42, -6, headY - 42);
      ctx.quadraticCurveTo(-10, headY - 26, -6, headY - 20);
      ctx.moveTo(14, headY - 18);
      ctx.quadraticCurveTo(24, headY - 42, 6, headY - 42);
      ctx.quadraticCurveTo(10, headY - 26, 6, headY - 20);
      ctx.fill();
      ctx.stroke();
    }

    // 5. Handheld Prop
    if (traits.prop === 'COFFEE') {
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.fillRect(28, 8, 18, 22);
      ctx.strokeRect(28, 8, 18, 22);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(26, 4, 22, 5);
    } else if (traits.prop === 'BOOMBOX') {
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.fillRect(-48, 8, 34, 22);
      ctx.strokeRect(-48, 8, 34, 22);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-39, 19, 5, 0, Math.PI * 2);
      ctx.arc(-23, 19, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (traits.prop === 'BALLOON') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(34, 18);
      ctx.lineTo(42, -16);
      ctx.stroke();
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(42, -30, 14, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (traits.prop === 'SKATEBOARD') {
      ctx.fillStyle = '#34d399';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-42, 46, 84, 10, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(-24, 58, 5, 0, Math.PI * 2);
      ctx.arc(24, 58, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (traits.prop === 'VIP_PASS') {
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-14, 12, 28, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1e1b4b';
      ctx.font = '900 9px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('VIP', 0, 21);
    }

    ctx.restore();
  }
}
