import {
  getClubAtmosphere,
  ROPE_STYLE_MAP,
  STAMP_STYLE_MAP,
  THEME_ATMOSPHERE_OVERRIDES,
  TRAIL_STYLE_MAP,
  type ClubMotif,
  type RopeMaterialStyle,
  type StampCrestStyle,
  type TrailRenderStyle,
} from '../config/art-direction.config';
import { BALANCE } from '../config/balance.config';
import { findCosmeticById } from '../config/cosmetics.data';
import type { ShiftSnapshot } from '../core/simulation/shift-controller';
import type {
  CosmeticItem,
  DisasterType,
  GuestTraits,
  RuleInstruction,
  SwipeDirection,
  TraitId,
} from '../core/types';
import type { FeedbackState } from './feedback';
import type { ParticlePool } from './particles';
import type { FlyingGuest, FlyingGuestPool } from './ragdoll';
import type { DragPreviewState } from './swipe-input';
import { hexOrCssToRgba, ProceduralTextureCache } from './texture-cache';

export interface BounceCosmeticStyle {
  readonly rope: CosmeticItem;
  readonly stamp: CosmeticItem;
  readonly trail: CosmeticItem;
  readonly theme: CosmeticItem;
}

interface AmbientMote {
  readonly baseX: number;
  readonly baseY: number;
  readonly speedY: number;
  readonly swayAmp: number;
  readonly swayFreq: number;
  readonly phase: number;
  readonly size: number;
  readonly alpha: number;
}

interface EffectiveAtmosphere {
  readonly bgTop: string;
  readonly bgMid: string;
  readonly bgBottom: string;
  readonly facadeStone: string;
  readonly facadeShadow: string;
  readonly facadeRim: string;
  readonly floorTop: string;
  readonly floorBottom: string;
  readonly floorSeam: string;
  readonly keyLightColor: string;
  readonly rimAccent: string;
  readonly secondaryAccent: string;
  readonly moteColor: string;
  readonly motif: ClubMotif;
}

function drawVectorStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points = 5,
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawVectorCheckmark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
): void {
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.48, cy + size * 0.04);
  ctx.lineTo(cx - size * 0.12, cy + size * 0.38);
  ctx.lineTo(cx + size * 0.5, cy - size * 0.36);
  ctx.stroke();
}

function drawVectorCross(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
): void {
  ctx.beginPath();
  ctx.moveTo(cx - size, cy - size);
  ctx.lineTo(cx + size, cy + size);
  ctx.moveTo(cx + size, cy - size);
  ctx.lineTo(cx - size, cy + size);
  ctx.stroke();
}

function drawVectorShield(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - h * 0.5);
  ctx.lineTo(cx + w * 0.5, cy - h * 0.32);
  ctx.quadraticCurveTo(cx + w * 0.46, cy + h * 0.28, cx, cy + h * 0.52);
  ctx.quadraticCurveTo(cx - w * 0.46, cy + h * 0.28, cx - w * 0.5, cy - h * 0.32);
  ctx.closePath();
}

export class GameRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly textures = new ProceduralTextureCache();
  private readonly motes: readonly AmbientMote[];
  private staticLayer: HTMLCanvasElement | null = null;
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private cssWidth = 400;
  private cssHeight = 700;
  private dpr = 1;
  private animTimeSec = 0;
  private activeClubIndex = 1;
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
    this.motes = this.createAmbientMotes(26);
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
    if (snapshot.shift.clubIndex !== this.activeClubIndex) {
      this.activeClubIndex = snapshot.shift.clubIndex;
      this.rebuildStaticLayer();
    }

    const atmo = this.resolveAtmosphere();
    const ctx = this.ctx;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = atmo.bgBottom;
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

    ctx.save();
    ctx.translate(this.offsetX + feedback.shakeX, this.offsetY + feedback.shakeY);
    ctx.scale(this.scale, this.scale);

    ctx.beginPath();
    ctx.rect(0, 0, BALANCE.playfield.logicalWidth, BALANCE.playfield.logicalHeight);
    ctx.clip();

    // Spring Camera Lead & Tension Zoom centered on playfield focal point (200, 380)
    if (feedback.zoom !== 1 || feedback.leadX !== 0 || feedback.leadY !== 0) {
      ctx.translate(200 + feedback.leadX, 380 + feedback.leadY);
      ctx.scale(feedback.zoom, feedback.zoom);
      ctx.translate(-200, -380);
    }

    // Layer 1 (Tier 4): Pre-baked Monument-Valley stone backdrop & perspective sidewalk
    if (this.staticLayer) {
      ctx.drawImage(
        this.staticLayer,
        0,
        0,
        BALANCE.playfield.logicalWidth,
        BALANCE.playfield.logicalHeight,
      );
    }

    // Blind Pause Curtain hides all gameplay information cleanly
    if (snapshot.blindPaused) {
      this.renderBlindPauseCurtain(atmo);
      ctx.restore();
      return;
    }

    // Layer 2 (Tier 4B): Subtle living parallax motes & dynamic ambient spotlight breath
    this.renderAmbientAtmosphere(atmo, drag);

    // Layer 3 (Tier 2A): Interactive Stage Floor Plinth & Illuminated Conduit Tracks
    this.renderStagePlinth(atmo, drag, snapshot);

    // Layer 4 (Tier 3A): Beveled Club Lounge Window + Diegetic Heart Lamps + Spectral Equalizer + DJ Booth
    this.renderClubWindow(snapshot, atmo);
    if (snapshot.state !== 'MENU') {
      this.renderDiegeticHeartLamps(snapshot);
    }

    // Layer 5 (Tier 2B): 3 Sculpted Spatial Portals (Reject LEFT, Admit RIGHT, VIP TOP)
    this.renderDirectionalGates(drag, snapshot, atmo);

    // Layer 6 (Tier 3B): Waiting Next Guest Preview + Material Stanchions & Velvet Rope
    if (snapshot.nextGuest && snapshot.state !== 'MENU') {
      ctx.save();
      ctx.globalAlpha = 0.52;
      this.drawGuestCharacter(snapshot.nextGuest.traits, 200, 616, 0.54, 0, 1);
      ctx.restore();
    }
    this.renderVelvetRope(atmo);

    // Layer 7 (Tier 1A): Flying Ragdoll Guests with Pre-Allocated Multi-Style Trails
    this.renderFlyingGuests(ragdolls);

    // Layer 8 (Tier 1B): Active Guest + Tension Tether + Patience Halo + Live Drag Stamp + Onboarding
    if (snapshot.currentGuest && snapshot.state !== 'MENU') {
      const gx =
        BALANCE.playfield.cardAnchorX + (drag.active ? drag.dx * 0.9 : feedback.cardOffsetX);
      const gy =
        BALANCE.playfield.cardAnchorY + (drag.active ? drag.dy * 0.9 : feedback.cardOffsetY);
      const bob = this.reducedMotion ? 0 : Math.sin(this.animTimeSec * 4.2) * 2.5;
      const anchorY = gy + bob;

      if (drag.active && drag.direction !== null) {
        this.renderTensionTether(200, 466, gx, anchorY, drag.direction, drag.ratio);
      }

      this.renderPatienceRing(gx, anchorY, snapshot.patienceRatio, atmo);

      const speedNorm = Math.min(1, Math.hypot(drag.vx, drag.vy) / 1400);
      const stretch = !this.reducedMotion && drag.active ? speedNorm * 0.065 : 0;
      const scaleX = feedback.cardScale * (1 + stretch);
      const scaleY = feedback.cardScale * (1 - stretch * 0.7);

      ctx.save();
      ctx.translate(gx, anchorY);
      ctx.scale(scaleX, scaleY);
      this.drawGuestCharacter(
        snapshot.currentGuest.traits,
        0,
        0,
        1,
        drag.tiltRad,
        snapshot.patienceRatio,
      );
      ctx.restore();

      if (drag.active && drag.direction !== null) {
        this.renderDragStamp(gx, anchorY - 94, drag.direction, drag.committed, drag.ratio);
      }

      if (
        snapshot.currentGuest.onboardingHint &&
        snapshot.state === 'QUEUE_ACTIVE' &&
        !drag.active
      ) {
        this.renderOnboardingHint(snapshot.currentGuest.onboardingHint);
      }
    }

    // Layer 9 (Tier 1C): Zero-Emoji Rule Announcement Plaque & Flashback Thought Plaque
    if (snapshot.state === 'RULE_ANNOUNCE' && snapshot.announcedRule) {
      this.renderRuleBubble(snapshot.announcedRule, atmo);
    }

    if (snapshot.state === 'FLASHBACK_FEEDBACK' && snapshot.flashbackOutcome) {
      this.renderFlashbackBubble(snapshot.flashbackOutcome);
    }

    if (snapshot.assistActive && snapshot.state === 'QUEUE_ACTIVE') {
      this.renderAssistPocketNote(snapshot, atmo);
    }

    // Layer 10: Pooled Particles & Popups + Transient Screen Flash
    particles.render(ctx);

    if (feedback.flashColor && feedback.flashAlpha > 0.01) {
      ctx.fillStyle = feedback.flashColor;
      ctx.globalAlpha = feedback.flashAlpha;
      ctx.fillRect(0, 0, BALANCE.playfield.logicalWidth, BALANCE.playfield.logicalHeight);
      ctx.globalAlpha = 1;
    }

    // Diegetic Low-Patience & Last-Heart Peripheral Tension Pulse
    if (snapshot.state === 'QUEUE_ACTIVE' && !this.reducedMotion) {
      const lowPatience = snapshot.patienceRatio < 0.32 ? (0.32 - snapshot.patienceRatio) / 0.32 : 0;
      const lastHeart = snapshot.heartsRemaining === 1 ? 0.35 : 0;
      const danger = Math.max(lowPatience, lastHeart);
      if (danger > 0.02) {
        const pulse = 0.55 + 0.45 * Math.sin(this.animTimeSec * 11);
        const alpha = danger * (0.14 + pulse * 0.14);
        ctx.save();
        ctx.strokeStyle = hexOrCssToRgba('#ff3b6b', alpha);
        ctx.lineWidth = 14;
        ctx.strokeRect(4, 4, 392, 692);
        ctx.restore();
      }
    }

    // Snappy Zero-Lag Retry Sweep Wipe
    if (feedback.retrySweepProgress > 0 && feedback.retrySweepProgress < 1) {
      const p = feedback.retrySweepProgress;
      const sweepX = -160 + p * 720;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const sweepGrad = ctx.createLinearGradient(sweepX - 80, 0, sweepX + 80, 700);
      sweepGrad.addColorStop(0, 'rgba(20, 241, 217, 0)');
      sweepGrad.addColorStop(0.5, 'rgba(20, 241, 217, 0.28)');
      sweepGrad.addColorStop(1, 'rgba(20, 241, 217, 0)');
      ctx.fillStyle = sweepGrad;
      ctx.fillRect(0, 0, BALANCE.playfield.logicalWidth, BALANCE.playfield.logicalHeight);
      ctx.restore();
    }

    ctx.restore();
  }

  private resolveAtmosphere(): EffectiveAtmosphere {
    const club = getClubAtmosphere(this.activeClubIndex);
    if (this.highContrastColorblind) {
      const hc = THEME_ATMOSPHERE_OVERRIDES.theme_high_contrast!;
      return {
        ...hc,
        facadeShadow: '#010203',
        floorTop: '#06070a',
        floorBottom: '#000000',
        floorSeam: 'rgba(255, 255, 255, 0.14)',
        motif: club.motif,
      };
    }

    const override = THEME_ATMOSPHERE_OVERRIDES[this.style.theme.id];
    if (override) {
      return {
        ...override,
        facadeShadow: club.facadeShadow,
        floorTop: club.floorTop,
        floorBottom: club.floorBottom,
        floorSeam: club.floorSeam,
        motif: club.motif,
      };
    }

    return club;
  }

  private createAmbientMotes(count: number): readonly AmbientMote[] {
    let seed = 0x517cc1b7;
    const next = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const out: AmbientMote[] = [];
    for (let i = 0; i < count; i++) {
      out.push({
        baseX: 16 + next() * 368,
        baseY: 45 + next() * 610,
        speedY: 4 + next() * 10,
        swayAmp: 4 + next() * 9,
        swayFreq: 0.4 + next() * 0.9,
        phase: next() * Math.PI * 2,
        size: 1.0 + next() * 1.9,
        alpha: 0.14 + next() * 0.24,
      });
    }
    return out;
  }

  private rebuildStaticLayer(): void {
    const atmo = this.resolveAtmosphere();
    this.staticLayer = this.textures.buildBackdropCanvas({
      dpr: this.dpr,
      bgTop: atmo.bgTop,
      bgMid: atmo.bgMid,
      bgBottom: atmo.bgBottom,
      facadeStone: atmo.facadeStone,
      facadeShadow: atmo.facadeShadow,
      facadeRim: atmo.facadeRim,
      floorTop: atmo.floorTop,
      floorBottom: atmo.floorBottom,
      floorSeam: atmo.floorSeam,
      keyLightColor: atmo.keyLightColor,
      rimAccent: atmo.rimAccent,
      motif: atmo.motif,
      highContrast: this.highContrastColorblind,
    });
  }

  private drawGlowBloom(cx: number, cy: number, radius: number, color: string, alpha: number): void {
    if (alpha <= 0.01) return;
    const sprite = this.textures.getGlowSprite(color);
    this.ctx.save();
    this.ctx.globalCompositeOperation = 'lighter';
    this.ctx.globalAlpha = Math.min(1, alpha);
    this.ctx.drawImage(sprite, cx - radius, cy - radius, radius * 2, radius * 2);
    this.ctx.restore();
  }

  private renderAmbientAtmosphere(atmo: EffectiveAtmosphere, drag: DragPreviewState): void {
    const ctx = this.ctx;
    const parallaxX = !this.reducedMotion && drag.active ? -drag.dx * 0.055 : 0;
    const parallaxY = !this.reducedMotion && drag.active ? -drag.dy * 0.04 : 0;

    // Gentle bioluminescent floor bloom behind stage anchor
    const breath = this.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(this.animTimeSec * 1.8);
    this.drawGlowBloom(200 + parallaxX, 465 + parallaxY, 130, atmo.rimAccent, 0.14 + breath * 0.06);

    if (this.reducedMotion) return;

    ctx.save();
    ctx.fillStyle = atmo.moteColor;
    for (const m of this.motes) {
      const y = ((m.baseY - this.animTimeSec * m.speedY) % 640 + 640) % 640 + 30;
      const x =
        m.baseX +
        Math.sin(this.animTimeSec * m.swayFreq + m.phase) * m.swayAmp +
        parallaxX * 1.4;
      ctx.globalAlpha = m.alpha * (0.7 + 0.3 * Math.sin(this.animTimeSec * 2 + m.phase));
      ctx.beginPath();
      ctx.arc(x, y, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderStagePlinth(
    atmo: EffectiveAtmosphere,
    drag: DragPreviewState,
    snapshot: ShiftSnapshot,
  ): void {
    const ctx = this.ctx;
    const cx = BALANCE.playfield.cardAnchorX;
    const cy = 500;
    const activeDir = drag.active ? drag.direction : null;
    const dragAmt = drag.active ? Math.max(0.25, drag.ratio) : 0;

    ctx.save();

    // Recessed floor conduits leading to LEFT, RIGHT, and UP portals
    const drawConduit = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      dir: SwipeDirection,
      color: string,
    ): void => {
      const isActive = activeDir === dir;
      ctx.strokeStyle = isActive
        ? hexOrCssToRgba(color, 0.4 + dragAmt * 0.5)
        : hexOrCssToRgba(color, 0.14);
      ctx.lineWidth = isActive ? 5 : 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      if (isActive && !this.reducedMotion) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([8, 10]);
        ctx.lineDashOffset = -this.animTimeSec * 48;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    };

    drawConduit(cx - 50, 456, 68, 456, 'LEFT', '#ff3b6b');
    drawConduit(cx + 50, 456, 332, 456, 'RIGHT', '#14f1d9');
    drawConduit(cx, 404, cx, 314, 'UP', '#ffd166');

    // Architectural stone circular plinth beneath active guest
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.44);

    const plinthGrad = ctx.createRadialGradient(0, -14, 12, 0, 0, 74);
    plinthGrad.addColorStop(0, '#221c3b');
    plinthGrad.addColorStop(0.75, '#120e24');
    plinthGrad.addColorStop(1, '#080612');
    ctx.fillStyle = plinthGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.fill();

    // Beveled brass / bioluminescent rim inlay
    const rimColor =
      activeDir === 'LEFT'
        ? '#ff3b6b'
        : activeDir === 'RIGHT'
          ? '#14f1d9'
          : activeDir === 'UP'
            ? '#ffd166'
            : atmo.rimAccent;
    ctx.strokeStyle = hexOrCssToRgba(rimColor, snapshot.state === 'QUEUE_ACTIVE' ? 0.55 : 0.28);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 68, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 48, Math.PI * 0.9, Math.PI * 1.9);
    ctx.stroke();

    // Diegetic Orbiting Fever Arcs around stage plinth when Combo Fever >= 2x
    if (snapshot.feverMultiplier >= 2 && snapshot.state === 'QUEUE_ACTIVE') {
      const spin = this.reducedMotion ? 0 : this.animTimeSec * (1.8 + snapshot.feverMultiplier * 0.7);
      const arcColor = snapshot.feverMultiplier >= 3 ? '#ffd166' : atmo.secondaryAccent;
      ctx.strokeStyle = arcColor;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (let a = 0; a < snapshot.feverMultiplier; a++) {
        const start = spin + (a * Math.PI * 2) / snapshot.feverMultiplier;
        ctx.beginPath();
        ctx.arc(0, 0, 77, start, start + 0.65);
        ctx.stroke();
      }
    }
    ctx.restore();

    ctx.restore();
  }

  private renderDiegeticHeartLamps(snapshot: ShiftSnapshot): void {
    const ctx = this.ctx;
    ctx.save();
    const xs = [166, 200, 234] as const;
    const y = 96;
    const lowHeartPulse =
      snapshot.heartsRemaining === 1 && !this.reducedMotion
        ? 0.5 + 0.5 * Math.sin(this.animTimeSec * 12)
        : 0;

    for (let i = 0; i < snapshot.maxHearts; i++) {
      const x = xs[i] ?? 200;
      const alive = i < snapshot.heartsRemaining;

      // Recessed obsidian socket
      ctx.fillStyle = '#090714';
      ctx.strokeStyle = alive
        ? snapshot.heartsRemaining === 1
          ? '#ff3b6b'
          : '#38bdf8'
        : 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (alive) {
        const lampColor = snapshot.heartsRemaining === 1 ? '#ff3b6b' : '#14f1d9';
        this.drawGlowBloom(x, y, 18, lampColor, 0.32 + lowHeartPulse * 0.25);
        ctx.fillStyle = lampColor;
        ctx.beginPath();
        ctx.arc(x, y, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x - 1.4, y - 1.4, 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Cracked extinguished filament X
        ctx.strokeStyle = 'rgba(255, 59, 107, 0.45)';
        ctx.lineWidth = 1.4;
        drawVectorCross(ctx, x, y, 3.2);
      }
    }
    ctx.restore();
  }

  private renderTensionTether(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    dir: SwipeDirection,
    ratio: number,
  ): void {
    const ctx = this.ctx;
    const color = dir === 'LEFT' ? '#ff3b6b' : dir === 'RIGHT' ? '#14f1d9' : '#ffd166';
    ctx.save();
    ctx.globalAlpha = 0.28 + ratio * 0.55;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5 + ratio * 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) * 0.5, Math.min(y0, y1) + 18, x1, y1 + 10);
    ctx.stroke();
    ctx.restore();
  }

  private renderBlindPauseCurtain(atmo: EffectiveAtmosphere): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#070511';
    ctx.fillRect(0, 0, BALANCE.playfield.logicalWidth, BALANCE.playfield.logicalHeight);

    // Subtle vertical pleated velvet drapes (zero opaque gameplay bleed)
    for (let x = 0; x < 400; x += 28) {
      const grad = ctx.createLinearGradient(x, 0, x + 28, 0);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.01)');
      grad.addColorStop(0.5, hexOrCssToRgba(this.style.rope.primaryColor, 0.09));
      grad.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 28, 700);
    }

    ctx.strokeStyle = hexOrCssToRgba(atmo.rimAccent, 0.55);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(18, 18, 364, 664, 18);
    ctx.stroke();

    // Sculpted center pause crest
    ctx.fillStyle = '#141028';
    ctx.beginPath();
    ctx.arc(200, 340, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(190, 326, 7, 28);
    ctx.fillRect(203, 326, 7, 28);
  }

  private renderClubWindow(snapshot: ShiftSnapshot, atmo: EffectiveAtmosphere): void {
    const ctx = this.ctx;
    const isDisaster = snapshot.state === 'FLASHBACK_FEEDBACK';
    const beatFreq = 1 + snapshot.feverMultiplier * 0.24;
    const beatPulse = this.reducedMotion
      ? 0.25
      : Math.abs(Math.sin(this.animTimeSec * Math.PI * 2 * beatFreq));

    ctx.save();

    // Outer recessed stone frame bevel
    ctx.fillStyle = '#090714';
    ctx.beginPath();
    ctx.roundRect(70, 110, 260, 142, 22);
    ctx.fill();

    // Main window housing
    const frameGrad = ctx.createLinearGradient(76, 116, 324, 248);
    frameGrad.addColorStop(0, isDisaster ? '#380918' : '#141029');
    frameGrad.addColorStop(1, isDisaster ? '#19050c' : '#090714');
    ctx.fillStyle = frameGrad;
    ctx.strokeStyle = isDisaster ? '#ff3b6b' : hexOrCssToRgba(atmo.rimAccent, 0.72);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(76, 116, 248, 130, 18);
    ctx.fill();
    ctx.stroke();

    // Clip interior
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(79, 119, 242, 124, 15);
    ctx.clip();

    // Moving Club Spotlights
    if (!this.reducedMotion && !isDisaster) {
      ctx.globalAlpha = 0.14 + beatPulse * 0.12;
      const beamColor = snapshot.feverMultiplier >= 3 ? '#ffd166' : atmo.secondaryAccent;
      ctx.fillStyle = beamColor;
      ctx.beginPath();
      ctx.moveTo(132, 119);
      ctx.lineTo(86 + beatPulse * 38, 243);
      ctx.lineTo(166 + beatPulse * 38, 243);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = atmo.rimAccent;
      ctx.beginPath();
      ctx.moveTo(268, 119);
      ctx.lineTo(222 - beatPulse * 32, 243);
      ctx.lineTo(312 - beatPulse * 32, 243);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Spectral EQ equalizer bars along rear club wall
    const barCount = 9;
    const eqStartX = 96;
    for (let b = 0; b < barCount; b++) {
      const wave = this.reducedMotion
        ? 0.45
        : 0.3 + 0.7 * Math.abs(Math.sin(this.animTimeSec * 5.2 + b * 0.75));
      const bh = 8 + wave * (14 + snapshot.feverMultiplier * 4);
      const bx = eqStartX + b * 24;
      ctx.fillStyle = hexOrCssToRgba(
        isDisaster ? '#ff3b6b' : b % 2 === 0 ? atmo.rimAccent : atmo.secondaryAccent,
        0.26,
      );
      ctx.beginPath();
      ctx.roundRect(bx, 204 - bh, 12, bh, 3);
      ctx.fill();
    }

    // Shaded DJ Silhouette & Articulated Head
    const djBob = this.reducedMotion ? 0 : -beatPulse * 4.5;
    ctx.fillStyle = '#1e223d';
    ctx.beginPath();
    ctx.roundRect(174, 190 + djBob, 52, 22, 10);
    ctx.fill();

    const djHeadGrad = ctx.createRadialGradient(196, 174 + djBob, 2, 200, 179 + djBob, 14);
    djHeadGrad.addColorStop(0, '#f8fafc');
    djHeadGrad.addColorStop(1, '#94a3b8');
    ctx.fillStyle = djHeadGrad;
    ctx.beginPath();
    ctx.arc(200, 179 + djBob, 12, 0, Math.PI * 2);
    ctx.fill();

    // DJ glowing headphones band + earcups
    ctx.strokeStyle = isDisaster ? '#ff3b6b' : atmo.rimAccent;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(200, 179 + djBob, 14.5, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = isDisaster ? '#ff3b6b' : atmo.secondaryAccent;
    ctx.beginPath();
    ctx.roundRect(183, 174 + djBob, 5, 11, 2.5);
    ctx.roundRect(212, 174 + djBob, 5, 11, 2.5);
    ctx.fill();

    // Brushed DJ Booth Console + Dual Vinyl Turntables
    const boothGrad = ctx.createLinearGradient(136, 206, 136, 243);
    boothGrad.addColorStop(0, '#2a274f');
    boothGrad.addColorStop(1, '#121024');
    ctx.fillStyle = boothGrad;
    ctx.beginPath();
    ctx.roundRect(136, 206, 128, 38, [8, 8, 0, 0]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    for (const px of [168, 232]) {
      ctx.fillStyle = '#090b14';
      ctx.beginPath();
      ctx.arc(px, 214, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = atmo.secondaryAccent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, 214, 7.5, this.animTimeSec * 4, this.animTimeSec * 4 + Math.PI * 1.1);
      ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(px, 214, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Specular glass streak across lounge window
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.beginPath();
    ctx.moveTo(86, 119);
    ctx.lineTo(148, 119);
    ctx.lineTo(106, 243);
    ctx.lineTo(79, 243);
    ctx.closePath();
    ctx.fill();

    // Zero-Emoji Comedy Disaster Vector Vignettes!
    if (isDisaster && snapshot.flashbackOutcome) {
      this.renderVectorDisasterScene(snapshot.flashbackOutcome.disaster);
    }

    ctx.restore(); // end clip

    // Outer glass rim highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(79, 119, 242, 124, 15);
    ctx.stroke();

    ctx.restore();
  }

  private renderVectorDisasterScene(disaster: DisasterType): void {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(136, 19, 55, 0.62)';
    ctx.fillRect(79, 119, 242, 124);

    // Radiating comic shock spikes around center (200, 178)
    ctx.save();
    ctx.translate(200, 176);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + 0.2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 28, Math.sin(a) * 28);
      ctx.lineTo(Math.cos(a) * 44, Math.sin(a) * 44);
      ctx.stroke();
    }

    if (disaster === 'DJ_SPILL') {
      // Tipped coffee cup + splashing wave
      ctx.rotate(-0.45);
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-14, -12, 24, 26, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.ellipse(18, 6, 16, 7, 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (disaster === 'SPEAKER_BLOWOUT') {
      // Shaking blown subwoofer + jagged crack
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-22, -20, 44, 36, 6);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ff3b6b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10, -14);
      ctx.lineTo(2, -2);
      ctx.lineTo(-5, 5);
      ctx.lineTo(9, 14);
      ctx.stroke();
    } else if (disaster === 'BALLOON_POP') {
      // Popped jagged starburst + dangling string
      ctx.fillStyle = '#fb7185';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      drawVectorStar(ctx, 0, -4, 24, 10, 7);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.quadraticCurveTo(8, 22, -4, 30);
      ctx.stroke();
    } else {
      // ROYAL_TANTRUM / VIP_SNUB: Fractured golden crown
      ctx.fillStyle = '#ffd166';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-20, 12);
      ctx.lineTo(-22, -12);
      ctx.lineTo(-8, 0);
      ctx.lineTo(-1, -18);
      ctx.lineTo(8, 0);
      ctx.lineTo(22, -12);
      ctx.lineTo(20, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private renderDirectionalGates(
    drag: DragPreviewState,
    snapshot: ShiftSnapshot,
    atmo: EffectiveAtmosphere,
  ): void {
    const ctx = this.ctx;
    const activeDir = drag.active ? drag.direction : null;
    const ratio = drag.active ? drag.ratio : 0;

    // 1. LEFT GATE: REJECT CHUTE (Crimson Obsidian Vault)
    const leftActive = activeDir === 'LEFT';
    if (leftActive) {
      this.drawGlowBloom(38, 450, 72, '#ff3b6b', 0.35 + ratio * 0.4);
    }
    ctx.save();
    const leftGrad = ctx.createLinearGradient(8, 386, 66, 514);
    leftGrad.addColorStop(0, leftActive ? 'rgba(255, 59, 107, 0.38)' : 'rgba(38, 12, 24, 0.78)');
    leftGrad.addColorStop(1, leftActive ? 'rgba(136, 19, 55, 0.48)' : 'rgba(15, 7, 16, 0.9)');
    ctx.fillStyle = leftGrad;
    ctx.strokeStyle = leftActive ? '#ff4d79' : 'rgba(255, 59, 107, 0.5)';
    ctx.lineWidth = leftActive ? 3 : 1.75;
    ctx.beginPath();
    ctx.roundRect(10, 388, 56, 124, 15);
    ctx.fill();
    ctx.stroke();

    // Redundant Colorblind Hatch Pattern on Reject Chute
    if (this.highContrastColorblind || leftActive) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(12, 390, 52, 120, 13);
      ctx.clip();
      ctx.strokeStyle = this.highContrastColorblind
        ? 'rgba(255, 90, 120, 0.35)'
        : 'rgba(255, 90, 120, 0.14)';
      ctx.lineWidth = 3;
      for (let sy = 380; sy < 525; sy += 16) {
        ctx.beginPath();
        ctx.moveTo(10, sy);
        ctx.lineTo(66, sy - 20);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Vector Reject Chevron
    ctx.strokeStyle = '#ff6b8b';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(46, 434);
    ctx.lineTo(28, 446);
    ctx.lineTo(46, 458);
    ctx.moveTo(28, 446);
    ctx.lineTo(50, 446);
    ctx.stroke();
    ctx.fillStyle = '#fda4af';
    ctx.font = '800 10px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OUT', 38, 478);
    ctx.restore();

    // 2. RIGHT GATE: ADMIT ARCHWAY (Bioluminescent Frosted Glass)
    const rightActive = activeDir === 'RIGHT';
    if (rightActive) {
      this.drawGlowBloom(362, 450, 72, '#14f1d9', 0.35 + ratio * 0.4);
    }
    ctx.save();
    const rightGrad = ctx.createLinearGradient(334, 386, 392, 514);
    rightGrad.addColorStop(0, rightActive ? 'rgba(20, 241, 217, 0.34)' : 'rgba(10, 34, 38, 0.78)');
    rightGrad.addColorStop(1, rightActive ? 'rgba(6, 78, 72, 0.48)' : 'rgba(6, 16, 20, 0.9)');
    ctx.fillStyle = rightGrad;
    ctx.strokeStyle = rightActive ? '#2dd4bf' : 'rgba(20, 241, 217, 0.5)';
    ctx.lineWidth = rightActive ? 3 : 1.75;
    ctx.beginPath();
    ctx.roundRect(334, 388, 56, 124, 15);
    ctx.fill();
    ctx.stroke();

    // Diagonal glass reflection across right doorway
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.moveTo(340, 390);
    ctx.lineTo(366, 390);
    ctx.lineTo(346, 510);
    ctx.lineTo(336, 510);
    ctx.closePath();
    ctx.fill();

    // Vector Admit Arrow + Checkmark Crest
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(354, 434);
    ctx.lineTo(372, 446);
    ctx.lineTo(354, 458);
    ctx.moveTo(350, 446);
    ctx.lineTo(372, 446);
    ctx.stroke();
    ctx.fillStyle = '#99f6e4';
    ctx.font = '800 10px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('IN', 362, 478);
    ctx.restore();

    // 3. TOP GATE: VIP MEZZANINE ARCH (Champagne Brass & Diegetic Trigger Pips)
    const upActive = activeDir === 'UP';
    const vipReady =
      snapshot.activeRules.vipCountdown === 1 ||
      (snapshot.activeRules.vipCueTrait !== null && snapshot.state === 'QUEUE_ACTIVE');
    if (upActive || vipReady) {
      this.drawGlowBloom(200, 286, 68, '#ffd166', upActive ? 0.4 + ratio * 0.35 : 0.18);
    }
    ctx.save();
    const vipGrad = ctx.createLinearGradient(132, 260, 268, 308);
    vipGrad.addColorStop(0, upActive ? 'rgba(255, 209, 102, 0.38)' : 'rgba(34, 24, 10, 0.85)');
    vipGrad.addColorStop(1, 'rgba(14, 10, 20, 0.94)');
    ctx.fillStyle = vipGrad;
    ctx.strokeStyle = upActive ? '#fde047' : hexOrCssToRgba('#ffd166', vipReady ? 0.85 : 0.55);
    ctx.lineWidth = upActive ? 3 : 1.75;
    ctx.beginPath();
    ctx.roundRect(130, 262, 140, 44, 14);
    ctx.fill();
    ctx.stroke();

    // Stepped top keystone
    ctx.fillStyle = '#ffd166';
    drawVectorStar(ctx, 158, 284, 9, 4.2, 5);
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.font = '900 13px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VIP', 194, 285);

    // Diegetic Countdown Pips or Active VIP Cue indicator inside VIP Gate
    if (snapshot.activeRules.vipCountdown !== null) {
      const rem = Math.min(5, snapshot.activeRules.vipCountdown);
      for (let p = 0; p < rem; p++) {
        ctx.fillStyle = rem === 1 ? '#fde047' : atmo.rimAccent;
        ctx.beginPath();
        ctx.arc(224 + p * 10, 284, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (snapshot.activeRules.vipCueTrait) {
      this.drawTraitBadge(snapshot.activeRules.vipCueTrait, 244, 284, 0.5);
    } else {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(234, 288);
      ctx.lineTo(242, 279);
      ctx.lineTo(250, 288);
      ctx.stroke();
    }

    ctx.restore();
  }

  private renderVelvetRope(atmo: EffectiveAtmosphere): void {
    const ctx = this.ctx;
    const ropeStyle: RopeMaterialStyle = ROPE_STYLE_MAP[this.style.rope.id] ?? 'plush_velvet';
    const primary = this.style.rope.primaryColor;
    const secondary = this.style.rope.secondaryColor;
    const shadow = this.textures.getShadowSprite();

    ctx.save();

    // Ground contact shadows beneath both stanchion bases
    ctx.drawImage(shadow, 44, 560, 58, 26);
    ctx.drawImage(shadow, 298, 560, 58, 26);

    // Stanchion posts with 3D metallic cylindrical gradient
    for (const px of [73, 327]) {
      const postGrad = ctx.createLinearGradient(px - 6, 520, px + 6, 520);
      postGrad.addColorStop(0, '#78350f');
      postGrad.addColorStop(0.35, '#fef08a');
      postGrad.addColorStop(0.7, '#d97706');
      postGrad.addColorStop(1, '#451a03');

      // Weighted circular base
      ctx.fillStyle = postGrad;
      ctx.beginPath();
      ctx.ellipse(px, 574, 15, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Shaft
      ctx.fillRect(px - 5, 522, 10, 52);

      // Finial sphere with top-left specular dot
      ctx.beginPath();
      ctx.arc(px, 520, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.arc(px - 3, 517, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Material-Specific Draped Barrier
    const qx = 200;
    const qy = 568;
    const p0x = 78;
    const p0y = 532;
    const p2x = 322;
    const p2y = 532;

    if (ropeStyle === 'gilded_chain') {
      // 11 sculpted interlocking brass chain links following quadratic Bezier
      const links = 11;
      for (let i = 0; i <= links; i++) {
        const t = i / links;
        const omt = 1 - t;
        const lx = omt * omt * p0x + 2 * omt * t * qx + t * t * p2x;
        const ly = omt * omt * p0y + 2 * omt * t * qy + t * t * p2y;
        const tx = 2 * omt * (qx - p0x) + 2 * t * (p2x - qx);
        const ty = 2 * omt * (qy - p0y) + 2 * t * (p2y - qy);
        const angle = Math.atan2(ty, tx);

        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(angle);
        ctx.strokeStyle = i % 2 === 0 ? primary : secondary;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, 11, i % 2 === 0 ? 5.5 : 3.2, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    } else if (ropeStyle === 'cyber_conduit') {
      this.drawGlowBloom(200, 548, 92, primary, 0.2);
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.moveTo(p0x, p0y);
      ctx.quadraticCurveTo(qx, qy, p2x, p2y);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Twin holographic light rails
      ctx.strokeStyle = primary;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(p0x, p0y - 2.5);
      ctx.quadraticCurveTo(qx, qy - 2.5, p2x, p2y - 2.5);
      ctx.moveTo(p0x, p0y + 2.5);
      ctx.quadraticCurveTo(qx, qy + 2.5, p2x, p2y + 2.5);
      ctx.stroke();

      // Central energy coupler node
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(200, 550, 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Plush Velvet or Royal Tassel
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p0x, p0y + 3);
      ctx.quadraticCurveTo(qx, qy + 3, p2x, p2y + 3);
      ctx.stroke();

      ctx.strokeStyle = primary;
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(p0x, p0y);
      ctx.quadraticCurveTo(qx, qy, p2x, p2y);
      ctx.stroke();

      // Top highlight seam along plush fabric
      ctx.strokeStyle = hexOrCssToRgba(secondary, 0.55);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p0x + 4, p0y - 2);
      ctx.quadraticCurveTo(qx, qy - 2, p2x - 4, p2y - 2);
      ctx.stroke();

      if (ropeStyle === 'royal_tassel') {
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.arc(200, 551, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(195, 555);
        ctx.lineTo(205, 555);
        ctx.lineTo(208, 574);
        ctx.lineTo(192, 574);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Brass collar clasps on left/right rope ends
    ctx.fillStyle = atmo.secondaryAccent;
    ctx.fillRect(76, 528, 6, 9);
    ctx.fillRect(318, 528, 6, 9);

    ctx.restore();
  }

  private renderFlyingGuests(ragdolls: FlyingGuestPool): void {
    const ctx = this.ctx;
    const trailStyle: TrailRenderStyle = TRAIL_STYLE_MAP[this.style.trail.id] ?? 'glass_ribbon';

    for (const fg of ragdolls.getActive()) {
      this.renderGuestTrail(fg, trailStyle);
      ctx.save();
      ctx.globalAlpha = fg.alpha;
      this.drawGuestCharacter(fg.traits, fg.x, fg.y, fg.scale, fg.angle, 1);
      ctx.restore();
    }
  }

  private renderGuestTrail(fg: FlyingGuest, trailStyle: TrailRenderStyle): void {
    if (fg.trailCount < 2) return;
    const ctx = this.ctx;
    const primary = this.style.trail.primaryColor;
    const secondary = this.style.trail.secondaryColor;

    ctx.save();
    for (let i = 0; i < fg.trailCount - 1; i++) {
      const t = 1 - i / fg.trailCount;
      const x0 = fg.trailX[i] ?? fg.x;
      const y0 = fg.trailY[i] ?? fg.y;
      const x1 = fg.trailX[i + 1] ?? x0;
      const y1 = fg.trailY[i + 1] ?? y0;

      if (trailStyle === 'prism_confetti') {
        ctx.save();
        ctx.globalAlpha = fg.alpha * t * 0.8;
        ctx.fillStyle = i % 2 === 0 ? primary : secondary;
        ctx.translate(x0, y0);
        ctx.rotate(this.animTimeSec * 8 + i);
        const s = 4 + t * 5;
        ctx.fillRect(-s * 0.5, -s * 0.5, s, s);
        ctx.restore();
      } else if (trailStyle === 'twin_laser') {
        ctx.globalAlpha = fg.alpha * t * 0.85;
        ctx.strokeStyle = primary;
        ctx.lineWidth = 2.5 * t;
        ctx.beginPath();
        ctx.moveTo(x0, y0 - 7);
        ctx.lineTo(x1, y1 - 7);
        ctx.moveTo(x0, y0 + 7);
        ctx.lineTo(x1, y1 + 7);
        ctx.stroke();
      } else {
        // Tapered Bioluminescent Glass Ribbon
        ctx.globalAlpha = fg.alpha * t * 0.72;
        ctx.strokeStyle = primary;
        ctx.lineCap = 'round';
        ctx.lineWidth = 2 + t * 14;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        ctx.globalAlpha = fg.alpha * t * 0.5;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1 + t * 4;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private renderPatienceRing(
    x: number,
    y: number,
    ratio: number,
    atmo: EffectiveAtmosphere,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    const radius = 66;

    // Outer obsidian bezel groove
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();

    const color =
      ratio > 0.5 ? '#14f1d9' : ratio > 0.25 ? '#ffd166' : '#ff3b6b';

    if (ratio < 0.28) {
      this.drawGlowBloom(x, y, 88, '#ff3b6b', 0.22);
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();

    // Fine tick notches at 12, 3, 6, 9 o'clock
    ctx.strokeStyle = hexOrCssToRgba(atmo.rimAccent, 0.35);
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * (radius - 6), y + Math.sin(a) * (radius - 6));
      ctx.lineTo(x + Math.cos(a) * (radius + 5), y + Math.sin(a) * (radius + 5));
      ctx.stroke();
    }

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
    const stampStyle: StampCrestStyle = STAMP_STYLE_MAP[this.style.stamp.id] ?? 'obsidian_plate';
    const text = dir === 'LEFT' ? 'BOUNCE!' : dir === 'RIGHT' ? 'ADMIT' : 'VIP ★';
    const color =
      dir === 'LEFT'
        ? this.style.stamp.secondaryColor
        : dir === 'RIGHT'
          ? this.style.stamp.primaryColor
          : '#ffd166';

    if (committed) {
      this.drawGlowBloom(x, y, 74, color, 0.34);
    }

    ctx.save();
    ctx.globalAlpha = 0.5 + ratio * 0.5;
    ctx.translate(x, y);
    ctx.rotate(dir === 'LEFT' ? -0.14 : dir === 'RIGHT' ? 0.14 : 0);

    const plateGrad = ctx.createLinearGradient(0, -19, 0, 19);
    plateGrad.addColorStop(0, '#18142c');
    plateGrad.addColorStop(1, '#090714');
    ctx.fillStyle = plateGrad;
    ctx.strokeStyle = color;
    ctx.lineWidth = committed ? 3.2 : 2;

    if (stampStyle === 'gilded_octagon') {
      // Chamfered octagon gold badge
      ctx.beginPath();
      ctx.moveTo(-54, -19);
      ctx.lineTo(54, -19);
      ctx.lineTo(66, -7);
      ctx.lineTo(66, 7);
      ctx.lineTo(54, 19);
      ctx.lineTo(-54, 19);
      ctx.lineTo(-66, 7);
      ctx.lineTo(-66, -7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (stampStyle === 'holo_bracket') {
      ctx.beginPath();
      ctx.roundRect(-64, -19, 128, 38, 6);
      ctx.fill();
      ctx.stroke();
      // Corner reticle ticks
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-56, -13);
      ctx.lineTo(-48, -13);
      ctx.moveTo(48, 13);
      ctx.lineTo(56, 13);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.roundRect(-64, -19, 128, 38, 11);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = color;
    ctx.font = '900 15px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 1);
    ctx.restore();
  }

  private renderOnboardingHint(dir: SwipeDirection): void {
    const ctx = this.ctx;
    const t = this.reducedMotion ? 0.5 : (this.animTimeSec * 1.35) % 1;
    const x0 = 200;
    const y0 = 468;
    const dx = dir === 'LEFT' ? -98 : dir === 'RIGHT' ? 98 : 0;
    const dy = dir === 'UP' ? -98 : 0;
    const dotColor = dir === 'LEFT' ? '#ff3b6b' : dir === 'RIGHT' ? '#14f1d9' : '#ffd166';

    ctx.save();
    ctx.globalAlpha = 0.9 * (1 - t * 0.35);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + dx, y0 + dy);
    ctx.stroke();
    ctx.setLineDash([]);

    this.drawGlowBloom(x0 + dx * t, y0 + dy * t, 28, dotColor, 0.5);

    ctx.fillStyle = dotColor;
    ctx.beginPath();
    ctx.arc(x0 + dx * t, y0 + dy * t, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  private renderRuleBubble(rule: RuleInstruction, atmo: EffectiveAtmosphere): void {
    const ctx = this.ctx;
    const accent = rule.type === 'REPLACE_RULE' ? '#f59e0b' : atmo.rimAccent;
    this.drawGlowBloom(200, 191, 150, accent, 0.16);

    ctx.save();
    // Sculpted Architectural Obsidian-Ivory Plaque
    const plaqueGrad = ctx.createLinearGradient(58, 126, 58, 256);
    plaqueGrad.addColorStop(0, '#fffef9');
    plaqueGrad.addColorStop(1, '#ede9fe');
    ctx.fillStyle = plaqueGrad;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(56, 126, 288, 130, 22);
    ctx.fill();
    ctx.stroke();

    // Inner subtle hairline bevel
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(62, 132, 276, 118, 17);
    ctx.stroke();

    if (rule.type === 'BAN_TRAIT' && rule.targetTrait) {
      this.drawTraitBadge(rule.targetTrait, 136, 191, 1.38);

      // Crimson Seal Cross + Left Reject Arrow (100% Vector)
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      drawVectorCross(ctx, 224, 191, 14);
      this.drawActionArrow(ctx, 284, 191, 'LEFT', '#ef4444', 18);
    } else if (rule.type === 'REPLACE_RULE' && rule.replaceOldTrait && rule.targetTrait) {
      // Slashed Old Trait on Left -> Sculpted Swap Arrow -> Banned New Trait on Right
      ctx.save();
      ctx.globalAlpha = 0.48;
      this.drawTraitBadge(rule.replaceOldTrait, 102, 191, 1.0);
      ctx.restore();

      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(76, 164);
      ctx.lineTo(128, 218);
      ctx.stroke();

      this.drawActionArrow(ctx, 164, 191, 'RIGHT', '#f59e0b', 13);
      this.drawTraitBadge(rule.targetTrait, 224, 191, 1.15);

      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4.5;
      drawVectorCross(ctx, 282, 191, 11);
      this.drawActionArrow(ctx, 318, 191, 'LEFT', '#ef4444', 13);
    } else if (rule.type === 'VIP_NTH_GUEST') {
      // Vector Queue Pips + Numeric Multiplier + Gold Star Up
      const count = rule.countAhead ?? 3;
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 32px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`#${count}`, 118, 192);

      for (let p = 0; p < Math.min(5, count); p++) {
        ctx.fillStyle = p === count - 1 ? '#f59e0b' : '#94a3b8';
        ctx.beginPath();
        ctx.arc(166 + p * 12, 191, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#f59e0b';
      drawVectorStar(ctx, 250, 191, 18, 8.2, 5);
      ctx.fill();
      this.drawActionArrow(ctx, 298, 191, 'UP', '#d97706', 16);
    } else if (rule.type === 'VIP_CUE_TRAIT' && rule.targetTrait) {
      this.drawTraitBadge(rule.targetTrait, 136, 191, 1.38);
      ctx.fillStyle = '#f59e0b';
      drawVectorStar(ctx, 226, 191, 18, 8.2, 5);
      ctx.fill();
      this.drawActionArrow(ctx, 286, 191, 'UP', '#d97706', 17);
    } else if (rule.type === 'SAFE_PASS_EXCEPTION' && rule.exceptionTrait) {
      this.drawTraitBadge(rule.exceptionTrait, 136, 191, 1.38);
      ctx.fillStyle = '#10b981';
      drawVectorShield(ctx, 226, 191, 30, 34);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      drawVectorCheckmark(ctx, 226, 192, 13);
      this.drawActionArrow(ctx, 286, 191, 'RIGHT', '#10b981', 17);
    }

    ctx.restore();
  }

  private drawActionArrow(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    dir: SwipeDirection,
    color: string,
    size: number,
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    if (dir === 'LEFT') ctx.rotate(Math.PI);
    else if (dir === 'UP') ctx.rotate(-Math.PI / 2);

    ctx.strokeStyle = color;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-size * 0.7, 0);
    ctx.lineTo(size * 0.65, 0);
    ctx.moveTo(size * 0.15, -size * 0.55);
    ctx.lineTo(size * 0.7, 0);
    ctx.lineTo(size * 0.15, size * 0.55);
    ctx.stroke();
    ctx.restore();
  }

  private renderFlashbackBubble(outcome: NonNullable<ShiftSnapshot['flashbackOutcome']>): void {
    const ctx = this.ctx;
    ctx.save();

    const grad = ctx.createLinearGradient(96, 258, 96, 346);
    grad.addColorStop(0, '#2c0b18');
    grad.addColorStop(1, '#15060d');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#ff3b6b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(96, 258, 208, 86, 18);
    ctx.fill();
    ctx.stroke();

    if (outcome.culpritTrait) {
      this.drawTraitBadge(outcome.culpritTrait, 152, 301, 1.05);
    } else {
      ctx.fillStyle = '#ffd166';
      drawVectorStar(ctx, 152, 301, 18, 8, 5);
      ctx.fill();
    }

    const color =
      outcome.expectedAction === 'LEFT'
        ? '#ff6b8b'
        : outcome.expectedAction === 'RIGHT'
          ? '#14f1d9'
          : '#ffd166';
    if (outcome.expectedAction === 'LEFT') {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4;
      drawVectorCross(ctx, 218, 301, 10);
      this.drawActionArrow(ctx, 262, 301, 'LEFT', color, 15);
    } else if (outcome.expectedAction === 'RIGHT') {
      ctx.strokeStyle = '#14f1d9';
      ctx.lineWidth = 4;
      drawVectorCheckmark(ctx, 218, 301, 18);
      this.drawActionArrow(ctx, 262, 301, 'RIGHT', color, 15);
    } else {
      ctx.fillStyle = '#ffd166';
      drawVectorStar(ctx, 218, 301, 13, 5.8, 5);
      ctx.fill();
      this.drawActionArrow(ctx, 262, 301, 'UP', color, 15);
    }

    ctx.restore();
  }

  private renderAssistPocketNote(snapshot: ShiftSnapshot, atmo: EffectiveAtmosphere): void {
    const bans = snapshot.activeRules.bannedTraits;
    if (bans.length === 0) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = 'rgba(11, 15, 29, 0.92)';
    ctx.strokeStyle = atmo.secondaryAccent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(14, 322, 58 + bans.length * 36, 46, 12);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    drawVectorCross(ctx, 32, 345, 7);

    for (let i = 0; i < bans.length; i++) {
      const t = bans[i];
      if (t) this.drawTraitBadge(t, 64 + i * 36, 345, 0.56);
    }
    ctx.restore();
  }

  /**
   * Silhouette-first procedural trait medallion renderer (100% vector, beveled obsidian plate).
   */
  public drawTraitBadge(trait: TraitId, cx: number, cy: number, scale: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    const discGrad = ctx.createRadialGradient(-6, -8, 2, 0, 0, 24);
    discGrad.addColorStop(0, '#334155');
    discGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = discGrad;
    ctx.strokeStyle = this.highContrastColorblind ? '#ffffff' : '#64748b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner specular crescent along top-left bezel
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(0, 0, 21, Math.PI * 0.95, Math.PI * 1.65);
    ctx.stroke();

    if (trait === 'prop:COFFEE') {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(-10, -7, 17, 19, 3);
      ctx.fill();
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-10, 0, 17, 5);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(9, 2, 5, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.roundRect(-12, -11, 21, 4.5, 2);
      ctx.fill();
    } else if (trait === 'prop:BOOMBOX') {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.roundRect(-15, -8, 30, 19, 3);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-7, 2, 5, 0, Math.PI * 2);
      ctx.arc(7, 2, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-4, -5, 8, 3);
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2;
      ctx.strokeRect(-7, -14, 14, 6);
    } else if (trait === 'prop:BALLOON') {
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(0, -4, 11, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(-4, -9, 3, 5, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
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
      ctx.fillStyle = '#ff3b6b';
      ctx.beginPath();
      ctx.arc(0, 4, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (trait === 'head:TOP_HAT') {
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(-16, 5, 32, 5);
      ctx.fillRect(-10, -13, 20, 18);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-10, 1, 20, 3.5);
    } else if (trait === 'head:BEANIE') {
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(0, 4, 14, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#0891b2';
      ctx.fillRect(-14, 2, 28, 5);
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
      ctx.fillStyle = '#09090b';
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
      drawVectorStar(ctx, -8, 0, 7.5, 3.4, 5);
      ctx.fill();
      drawVectorStar(ctx, 8, 0, 7.5, 3.4, 5);
      ctx.fill();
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
   * Sculptural multi-layer vinyl-toy cartoon guest renderer.
   */
  public drawGuestCharacter(
    traits: GuestTraits,
    cx: number,
    cy: number,
    scale: number,
    angleRad: number,
    patienceRatio = 1,
  ): void {
    const ctx = this.ctx;
    const shadow = this.textures.getShadowSprite();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angleRad);
    ctx.scale(scale, scale);

    // Pre-baked soft contact shadow beneath guest
    ctx.drawImage(shadow, -44, 44, 88, 30);

    const suitHi = `hsl(${traits.accentHue}, 76%, 60%)`;
    const suitMid = `hsl(${traits.accentHue}, 68%, 45%)`;
    const suitDark = `hsl(${traits.accentHue}, 70%, 27%)`;
    const outline = this.highContrastColorblind ? '#ffffff' : '#090714';

    // 1. Multi-stop Shaded Body Silhouette + Rim Catchlight
    const bodyGrad = ctx.createLinearGradient(-32, -10, 32, 58);
    bodyGrad.addColorStop(0, suitHi);
    bodyGrad.addColorStop(0.55, suitMid);
    bodyGrad.addColorStop(1, suitDark);

    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = outline;
    ctx.lineWidth = this.highContrastColorblind ? 3.2 : 2.4;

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

    // Crisp Tailored Jacket V-Lapel Collar
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.lineTo(0, 18);
    ctx.lineTo(10, -2);
    ctx.closePath();
    ctx.fill();

    // Top-left rim light edge on torso
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-22, 2);
    ctx.lineTo(-10, -3);
    ctx.stroke();

    // 2. Sculptural 3D Head
    const headY = traits.body === 'TALL' ? -30 : -22;
    const headGrad = ctx.createRadialGradient(-8, headY - 8, 3, 0, headY, 26);
    if (traits.body === 'CAT') {
      headGrad.addColorStop(0, '#f1f5f9');
      headGrad.addColorStop(0.7, '#cbd5e1');
      headGrad.addColorStop(1, '#64748b');
    } else {
      headGrad.addColorStop(0, '#fef3c7');
      headGrad.addColorStop(0.7, '#fcd34d');
      headGrad.addColorStop(1, '#d97706');
    }

    ctx.fillStyle = headGrad;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, headY, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (traits.body === 'CAT') {
      ctx.fillStyle = '#e2e8f0';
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

    // Cheek warmth & glossy eyes with white catchlights
    ctx.fillStyle = 'rgba(244, 63, 94, 0.28)';
    ctx.beginPath();
    ctx.arc(-13, headY + 4, 4, 0, Math.PI * 2);
    ctx.arc(13, headY + 4, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-8, headY - 2, 3.6, 0, Math.PI * 2);
    ctx.arc(8, headY - 2, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-9, headY - 3.3, 1.3, 0, Math.PI * 2);
    ctx.arc(7, headY - 3.3, 1.3, 0, Math.PI * 2);
    ctx.fill();

    // Expressive mouth (calm smile -> impatient frown below 30% patience)
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (patienceRatio < 0.3) {
      ctx.arc(0, headY + 12, 6.5, 1.15 * Math.PI, 1.85 * Math.PI);
      // Impatient brow tilt
      ctx.moveTo(-12, headY - 9);
      ctx.lineTo(-4, headY - 6);
      ctx.moveTo(12, headY - 9);
      ctx.lineTo(4, headY - 6);
    } else {
      ctx.arc(0, headY + 6, 7, 0.15 * Math.PI, 0.85 * Math.PI);
    }
    ctx.stroke();

    // 3. Eyewear
    if (traits.eyewear === 'SHADES') {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-19, headY - 8, 16, 10);
      ctx.fillRect(3, headY - 8, 16, 10);
      ctx.fillRect(-3, headY - 5, 6, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(-17, headY - 6, 6, 2);
      ctx.fillRect(5, headY - 6, 6, 2);
    } else if (traits.eyewear === 'MONOCLE') {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(9, headY - 2, 8.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(17, headY);
      ctx.quadraticCurveTo(19, headY + 10, 14, headY + 18);
      ctx.stroke();
    } else if (traits.eyewear === 'STAR_GLASSES') {
      ctx.fillStyle = '#f472b6';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      drawVectorStar(ctx, -9, headY - 2, 8, 3.6, 5);
      ctx.fill();
      ctx.stroke();
      drawVectorStar(ctx, 9, headY - 2, 8, 3.6, 5);
      ctx.fill();
      ctx.stroke();
    } else if (traits.eyewear === 'VR_VISOR') {
      ctx.fillStyle = '#00f5d4';
      ctx.beginPath();
      ctx.roundRect(-21, headY - 9, 42, 13, 5);
      ctx.fill();
      ctx.strokeStyle = '#042f2e';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-15, headY - 5, 30, 2);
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
      ctx.fillStyle = '#ff3b6b';
      ctx.beginPath();
      ctx.arc(0, headY - 26, 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (traits.headwear === 'TOP_HAT') {
      ctx.fillStyle = '#7c3aed';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.fillRect(-22, headY - 23, 44, 6);
      ctx.strokeRect(-22, headY - 23, 44, 6);
      ctx.fillRect(-13, headY - 47, 26, 24);
      ctx.strokeRect(-13, headY - 47, 26, 24);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-13, headY - 28, 26, 5);
    } else if (traits.headwear === 'BEANIE') {
      ctx.fillStyle = '#06b6d4';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, headY - 16, 20, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0891b2';
      ctx.fillRect(-20, headY - 19, 40, 6);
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

    // 5. Tactile Handheld Props
    if (traits.prop === 'COFFEE') {
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(28, 8, 18, 22, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#78350f';
      ctx.fillRect(28, 16, 18, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(26, 4, 22, 5);
    } else if (traits.prop === 'BOOMBOX') {
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-48, 8, 34, 22, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-39, 19, 5, 0, Math.PI * 2);
      ctx.arc(-23, 19, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-35, 11, 8, 3);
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
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(37, -36, 4, 6, -0.35, 0, Math.PI * 2);
      ctx.fill();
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
