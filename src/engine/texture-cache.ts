import type { ClubMotif } from '../config/art-direction.config';
import { BALANCE } from '../config/balance.config';

export interface StaticBackdropOptions {
  readonly dpr: number;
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
  readonly motif: ClubMotif;
  readonly highContrast: boolean;
}

export function hexOrCssToRgba(color: string, alpha: number): string {
  const trimmed = color.trim();
  if (trimmed.startsWith('#')) {
    let hex = trimmed.slice(1);
    if (hex.length === 3) {
      hex = hex
        .split('')
        .map((c) => c + c)
        .join('');
    }
    if (hex.length === 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
      }
    }
  }
  return color;
}

export class ProceduralTextureCache {
  private noiseCanvas: HTMLCanvasElement | null = null;
  private shadowCanvas: HTMLCanvasElement | null = null;
  private readonly glowSprites = new Map<string, HTMLCanvasElement>();

  public getNoiseCanvas(): HTMLCanvasElement {
    if (this.noiseCanvas) {
      return this.noiseCanvas;
    }
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(size, size);
      const data = img.data;
      let seed = 0x9e3779b9;
      for (let i = 0; i < data.length; i += 4) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const v = (seed >>> 24) & 0xff;
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = Math.min(255, v + 14);
        data[i + 3] = 14;
      }
      ctx.putImageData(img, 0, 0);
    }
    this.noiseCanvas = canvas;
    return canvas;
  }

  public getShadowSprite(): HTMLCanvasElement {
    if (this.shadowCanvas) {
      return this.shadowCanvas;
    }
    const w = 96;
    const h = 48;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      ctx.scale(1, 0.5);
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, w * 0.48);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
      grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    this.shadowCanvas = canvas;
    return canvas;
  }

  public getGlowSprite(color: string): HTMLCanvasElement {
    const cached = this.glowSprites.get(color);
    if (cached) {
      return cached;
    }
    if (this.glowSprites.size >= 48) {
      const firstKey = this.glowSprites.keys().next().value;
      if (firstKey !== undefined) {
        this.glowSprites.delete(firstKey);
      }
    }

    const size = 96;
    const half = size * 0.5;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0, hexOrCssToRgba(color, 0.72));
      grad.addColorStop(0.28, hexOrCssToRgba(color, 0.34));
      grad.addColorStop(0.65, hexOrCssToRgba(color, 0.09));
      grad.addColorStop(1, hexOrCssToRgba(color, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    this.glowSprites.set(color, canvas);
    return canvas;
  }

  public buildBackdropCanvas(opts: StaticBackdropOptions): HTMLCanvasElement {
    const w = BALANCE.playfield.logicalWidth;
    const h = BALANCE.playfield.logicalHeight;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * opts.dpr);
    canvas.height = Math.round(h * opts.dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    ctx.setTransform(opts.dpr, 0, 0, opts.dpr, 0, 0);

    // Tier 4A: Deep three-stop obsidian sky & facade base
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, opts.bgTop);
    skyGrad.addColorStop(0.5, opts.bgMid);
    skyGrad.addColorStop(1, opts.bgBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // Directional top-left keylight wash
    const keyGrad = ctx.createRadialGradient(45, 55, 10, 140, 180, 320);
    keyGrad.addColorStop(0, opts.keyLightColor);
    keyGrad.addColorStop(0.55, hexOrCssToRgba(opts.rimAccent, 0.06));
    keyGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = keyGrad;
    ctx.fillRect(0, 0, w, 360);

    // Tier 4B: Club-specific Monument-Valley-inspired architecture (y = 0..342)
    this.drawFacadeMotif(ctx, opts, w);

    // Tier 4C: Perspective obsidian stone sidewalk (y = 342..700)
    const floorY = 342;
    const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
    floorGrad.addColorStop(0, opts.floorTop);
    floorGrad.addColorStop(1, opts.floorBottom);
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorY, w, h - floorY);

    // Recessed drop shadow along curb transition
    const curbShadow = ctx.createLinearGradient(0, floorY, 0, floorY + 26);
    curbShadow.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    curbShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = curbShadow;
    ctx.fillRect(0, floorY, w, 26);

    // Threshold stone curb trim with top-left catchlight
    ctx.fillStyle = opts.facadeStone;
    ctx.fillRect(0, floorY - 8, w, 9);
    ctx.fillStyle = hexOrCssToRgba(opts.facadeRim, opts.highContrast ? 0.55 : 0.28);
    ctx.fillRect(0, floorY - 8, w, 1.5);

    // Perspective stone tile seams radiating subtly from upper vanishing center
    ctx.strokeStyle = opts.floorSeam;
    ctx.lineWidth = 1;
    const vanishX = 200;
    const vanishY = 120;
    for (let k = -4; k <= 4; k++) {
      const bottomX = 200 + k * 66;
      const t = (floorY - vanishY) / (h - vanishY);
      const topX = vanishX + (bottomX - vanishX) * t;
      ctx.beginPath();
      ctx.moveTo(topX, floorY);
      ctx.lineTo(bottomX, h);
      ctx.stroke();
    }

    const rowYs = [380, 430, 495, 578, 670];
    for (const ry of rowYs) {
      ctx.beginPath();
      ctx.moveTo(0, ry);
      ctx.lineTo(w, ry);
      ctx.stroke();
    }

    // Subtle queue runner carpet leading toward center stage
    const runnerGrad = ctx.createLinearGradient(125, floorY, 275, h);
    runnerGrad.addColorStop(0, hexOrCssToRgba(opts.rimAccent, 0.08));
    runnerGrad.addColorStop(0.5, hexOrCssToRgba(opts.rimAccent, 0.035));
    runnerGrad.addColorStop(1, 'rgba(0, 0, 0, 0.12)');
    ctx.fillStyle = runnerGrad;
    ctx.beginPath();
    ctx.moveTo(156, floorY);
    ctx.lineTo(244, floorY);
    ctx.lineTo(278, h);
    ctx.lineTo(122, h);
    ctx.closePath();
    ctx.fill();

    // Runner edge trims
    ctx.strokeStyle = hexOrCssToRgba(opts.rimAccent, opts.highContrast ? 0.42 : 0.18);
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(156, floorY);
    ctx.lineTo(122, h);
    ctx.moveTo(244, floorY);
    ctx.lineTo(278, h);
    ctx.stroke();

    // Tiled mineral micro-grain across entire surface to kill plastic gradient banding
    const noisePattern = ctx.createPattern(this.getNoiseCanvas(), 'repeat');
    if (noisePattern) {
      ctx.fillStyle = noisePattern;
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle edge vignette for natural focus toward center playfield
    const vig = ctx.createRadialGradient(200, 380, 120, 200, 380, 420);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(0, 0, 0, 0.36)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    return canvas;
  }

  private drawFacadeMotif(
    ctx: CanvasRenderingContext2D,
    opts: StaticBackdropOptions,
    w: number,
  ): void {
    const rim = hexOrCssToRgba(opts.facadeRim, opts.highContrast ? 0.42 : 0.22);
    const stone = opts.facadeStone;
    const shadow = opts.facadeShadow;

    // Monument Valley stepped stone side pilasters shared as architectural frame
    const drawBeveledBlock = (x: number, y: number, bw: number, bh: number): void => {
      const grad = ctx.createLinearGradient(x, y, x + bw, y + bh);
      grad.addColorStop(0, stone);
      grad.addColorStop(1, shadow);
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, bw, bh);

      // Top-left rim catchlight
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(x, y + bh);
      ctx.lineTo(x, y);
      ctx.lineTo(x + bw, y);
      ctx.stroke();
    };

    if (opts.motif === 'arch_monolith') {
      drawBeveledBlock(12, 72, 46, 270);
      drawBeveledBlock(342, 72, 46, 270);
      // Recessed gothic/modern archways in masonry
      ctx.fillStyle = shadow;
      for (const ax of [35, 365]) {
        ctx.beginPath();
        ctx.arc(ax, 145, 13, Math.PI, 0);
        ctx.lineTo(ax + 13, 315);
        ctx.lineTo(ax - 13, 315);
        ctx.closePath();
        ctx.fill();
      }
      // Stepped crown lintel above lounge window
      drawBeveledBlock(66, 86, 268, 22);
    } else if (opts.motif === 'bass_cathedral') {
      drawBeveledBlock(8, 60, 56, 282);
      drawBeveledBlock(336, 60, 56, 282);
      // Acoustic louver baffles
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.5;
      for (let y = 94; y <= 314; y += 20) {
        ctx.beginPath();
        ctx.moveTo(16, y);
        ctx.lineTo(54, y + 6);
        ctx.moveTo(384, y);
        ctx.lineTo(346, y + 6);
        ctx.stroke();
      }
    } else if (opts.motif === 'orbital_prism') {
      // Brass planetarium concentric arches behind club facade
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.5;
      for (const r of [145, 175, 205]) {
        ctx.beginPath();
        ctx.arc(200, 195, r, Math.PI * 1.05, Math.PI * 1.95);
        ctx.stroke();
      }
      drawBeveledBlock(18, 120, 42, 222);
      drawBeveledBlock(340, 120, 42, 222);
    } else if (opts.motif === 'skyline_terrace') {
      // Stepped rooftop dusk skyline silhouettes
      const towers: readonly [number, number, number, number][] = [
        [8, 110, 42, 232],
        [44, 150, 34, 192],
        [322, 146, 34, 196],
        [350, 96, 42, 246],
      ];
      for (const [tx, ty, tw, th] of towers) {
        drawBeveledBlock(tx, ty, tw, th);
      }
      // Subtle spire lines
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(29, 76);
      ctx.lineTo(29, 110);
      ctx.moveTo(371, 64);
      ctx.lineTo(371, 96);
      ctx.stroke();
    } else if (opts.motif === 'cyber_vault') {
      // Angled bunker bulkhead walls + conduit channels
      ctx.fillStyle = shadow;
      ctx.fillRect(0, 56, w, 286);
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.4;
      for (let x = 22; x < 390; x += 68) {
        ctx.beginPath();
        ctx.moveTo(x, 68);
        ctx.lineTo(x + 24, 110);
        ctx.lineTo(x + 24, 342);
        ctx.stroke();
      }
      drawBeveledBlock(10, 92, 46, 250);
      drawBeveledBlock(344, 92, 46, 250);
    } else {
      // grand_obelisk
      drawBeveledBlock(14, 78, 44, 264);
      drawBeveledBlock(342, 78, 44, 264);
      // Central tapered obelisk peak rising behind lounge sign
      const obGrad = ctx.createLinearGradient(200, 40, 200, 240);
      obGrad.addColorStop(0, stone);
      obGrad.addColorStop(1, shadow);
      ctx.fillStyle = obGrad;
      ctx.beginPath();
      ctx.moveTo(200, 36);
      ctx.lineTo(246, 118);
      ctx.lineTo(154, 118);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Horizontal architectural ashlar mortar lines (very subtle, behind window layer)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
    ctx.lineWidth = 1;
    for (let y = 78; y < 334; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }
}
