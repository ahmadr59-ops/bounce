import { BALANCE } from '../config/balance.config';

export type ParticleKind =
  | 'VELOCITY_SPARK'
  | 'SHOCK_SHARD'
  | 'VORTEX_ATTRACT'
  | 'RING_PUFF'
  | 'STAR_GLINT';

interface Particle {
  active: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  gravity: number;
  drag: number;
  angle: number;
  angVel: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface ShockwaveRing {
  active: boolean;
  x: number;
  y: number;
  startRadius: number;
  endRadius: number;
  lineWidth: number;
  life: number;
  maxLife: number;
  color: string;
}

interface FloatingPopup {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  scale: number;
}

export class ParticlePool {
  private readonly particles: Particle[];
  private readonly shockwaves: ShockwaveRing[];
  private readonly popups: FloatingPopup[];
  private particleCursor = 0;
  private shockwaveCursor = 0;
  private popupCursor = 0;

  constructor() {
    this.particles = Array.from({ length: BALANCE.renderer.maxParticles }, () => ({
      active: false,
      kind: 'VELOCITY_SPARK',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      targetX: 0,
      targetY: 0,
      gravity: 0,
      drag: 0,
      angle: 0,
      angVel: 0,
      life: 0,
      maxLife: 1,
      size: 3,
      color: '#ffffff',
    }));

    this.shockwaves = Array.from({ length: BALANCE.renderer.maxShockwaves }, () => ({
      active: false,
      x: 0,
      y: 0,
      startRadius: 10,
      endRadius: 80,
      lineWidth: 3,
      life: 0,
      maxLife: 0.35,
      color: '#ffffff',
    }));

    this.popups = Array.from({ length: BALANCE.renderer.maxPopups }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      text: '',
      color: '#ffffff',
      scale: 1,
    }));
  }

  public clear(): void {
    for (const p of this.particles) p.active = false;
    for (const sw of this.shockwaves) sw.active = false;
    for (const pop of this.popups) pop.active = false;
  }

  public getActiveCounts(): { particles: number; shockwaves: number; popups: number } {
    let particles = 0;
    let shockwaves = 0;
    let popups = 0;
    for (const p of this.particles) if (p.active) particles++;
    for (const sw of this.shockwaves) if (sw.active) shockwaves++;
    for (const pop of this.popups) if (pop.active) popups++;
    return { particles, shockwaves, popups };
  }

  public spawnShockwave(
    x: number,
    y: number,
    startRadius: number,
    endRadius: number,
    color: string,
    maxLife = 0.34,
    lineWidth = 3.2,
  ): void {
    const sw = this.shockwaves[this.shockwaveCursor];
    this.shockwaveCursor = (this.shockwaveCursor + 1) % this.shockwaves.length;
    if (!sw) return;
    sw.active = true;
    sw.x = x;
    sw.y = y;
    sw.startRadius = startRadius;
    sw.endRadius = endRadius;
    sw.color = color;
    sw.maxLife = maxLife;
    sw.lineWidth = lineWidth;
    sw.life = 0;
  }

  public spawnAdmitBurst(x: number, y: number, color: string): void {
    this.spawnShockwave(358, 450, 14, 92, color, 0.32, 3.2);
    // Vortex particles streaming from stage pad into RIGHT glass archway (362, 450)
    for (let i = 0; i < 10; i++) {
      const a = -0.9 + (i / 10) * 1.8;
      const spd = 110 + (i % 4) * 45;
      this.emit({
        kind: 'VORTEX_ATTRACT',
        x: x - 50,
        y: y + (i - 5) * 6,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 35,
        targetX: 362,
        targetY: 450,
        gravity: 0,
        drag: 2.2,
        maxLife: 0.42,
        size: 3.4,
        color,
      });
    }
    // Crisp outward velocity sparks
    for (let i = 0; i < 8; i++) {
      const a = -0.6 + (i / 8) * 1.2;
      const spd = 170 + (i % 3) * 55;
      this.emit({
        kind: 'VELOCITY_SPARK',
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        gravity: 90,
        drag: 1.5,
        maxLife: 0.36,
        size: 2.6,
        color: i % 2 === 0 ? '#ffffff' : color,
      });
    }
  }

  public spawnYeetCloud(x: number, y: number, color: string): void {
    this.spawnShockwave(42, 450, 16, 98, '#ff3b6b', 0.34, 3.4);
    for (let i = 0; i < 8; i++) {
      const a = Math.PI - 0.8 + (i / 8) * 1.6;
      const spd = 115 + (i % 4) * 40;
      this.emit({
        kind: 'RING_PUFF',
        x: x + 20,
        y: y + (i - 4) * 4,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 30,
        gravity: 140,
        drag: 3.2,
        maxLife: 0.46,
        size: 4.5,
        color: i % 2 === 0 ? '#ff6b8b' : color,
      });
    }
    for (let i = 0; i < 10; i++) {
      const a = Math.PI - 0.65 + (i / 10) * 1.3;
      const spd = 185 + (i % 4) * 52;
      this.emit({
        kind: 'VELOCITY_SPARK',
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 40,
        gravity: 260,
        drag: 1.1,
        maxLife: 0.42,
        size: 2.8,
        color: i % 3 === 0 ? '#ffd166' : color,
      });
    }
  }

  public spawnVipConfetti(x: number, y: number): void {
    this.spawnShockwave(200, 286, 18, 128, '#ffd166', 0.42, 3.6);
    this.spawnShockwave(200, 286, 10, 82, '#14f1d9', 0.28, 2.4);
    const palette = ['#ffd166', '#ff2e93', '#14f1d9', '#c084fc', '#ffffff'] as const;

    for (let i = 0; i < 14; i++) {
      const a = -Math.PI * 0.9 + (i / 14) * Math.PI * 0.8;
      const spd = 150 + (i % 5) * 48;
      this.emit({
        kind: 'SHOCK_SHARD',
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 35,
        gravity: 340,
        drag: 1.4,
        angle: i * 0.5,
        angVel: (i % 2 === 0 ? 1 : -1) * (6 + (i % 4) * 2),
        maxLife: 0.72,
        size: 4.5,
        color: palette[i % palette.length] ?? '#ffd166',
      });
    }

    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * 2 * i) / 10;
      this.emit({
        kind: i % 2 === 0 ? 'STAR_GLINT' : 'VORTEX_ATTRACT',
        x: x + Math.cos(a) * 24,
        y: y + 90 + Math.sin(a) * 18,
        vx: Math.cos(a) * 90,
        vy: Math.sin(a) * 60 - 80,
        targetX: 200,
        targetY: 284,
        gravity: 0,
        drag: 1.8,
        maxLife: 0.52,
        size: 5.5,
        color: '#ffd166',
      });
    }
  }

  public spawnMistakeBurst(x: number, y: number): void {
    this.spawnShockwave(x, y, 16, 138, '#ff3b6b', 0.38, 4.2);
    this.spawnShockwave(200, 455, 22, 110, '#ff3b6b', 0.3, 2.5);
    for (let i = 0; i < 14; i++) {
      const a = (Math.PI * 2 * i) / 14;
      const spd = 155 + (i % 3) * 55;
      this.emit({
        kind: i % 2 === 0 ? 'SHOCK_SHARD' : 'VELOCITY_SPARK',
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        gravity: 220,
        drag: 1.6,
        angle: a,
        angVel: (i % 2 === 0 ? 1 : -1) * 9,
        maxLife: 0.5,
        size: 4.4,
        color: i % 3 === 0 ? '#ffd166' : '#ff3b6b',
      });
    }
  }

  public spawnClutchBurst(x: number, y: number, color: string): void {
    this.spawnShockwave(x, y, 28, 122, '#ffd166', 0.38, 3.0);
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8 + 0.2;
      const spd = 135;
      this.emit({
        kind: 'STAR_GLINT',
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        gravity: 0,
        drag: 3.4,
        maxLife: 0.45,
        size: 6,
        color: i % 2 === 0 ? '#ffd166' : color,
      });
    }
  }

  public spawnFeverUpBurst(x: number, y: number): void {
    this.spawnShockwave(x, y, 42, 146, '#ffd166', 0.4, 3.4);
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * 2 * i) / 10;
      this.emit({
        kind: 'STAR_GLINT',
        x,
        y,
        vx: Math.cos(a) * 165,
        vy: Math.sin(a) * 115 - 30,
        gravity: 60,
        drag: 2.2,
        maxLife: 0.48,
        size: 5.5,
        color: i % 2 === 0 ? '#ffd166' : '#14f1d9',
      });
    }
  }

  public spawnShiftClearFinale(): void {
    this.spawnShockwave(200, 320, 24, 180, '#14f1d9', 0.55, 3.8);
    const colors = ['#14f1d9', '#ffd166', '#ff2e93', '#c084fc'] as const;
    for (let i = 0; i < 18; i++) {
      const a = (Math.PI * 2 * i) / 18;
      this.emit({
        kind: i % 3 === 0 ? 'STAR_GLINT' : 'SHOCK_SHARD',
        x: 200,
        y: 340,
        vx: Math.cos(a) * (150 + (i % 4) * 45),
        vy: Math.sin(a) * (150 + (i % 4) * 45) - 60,
        gravity: 240,
        drag: 1.2,
        angle: a,
        angVel: 7,
        maxLife: 0.85,
        size: 5,
        color: colors[i % colors.length] ?? '#ffd166',
      });
    }
  }

  public spawnPopup(x: number, y: number, text: string, color: string, scale = 1): void {
    const pop = this.popups[this.popupCursor];
    this.popupCursor = (this.popupCursor + 1) % this.popups.length;
    if (!pop) return;
    pop.active = true;
    pop.x = x;
    pop.y = y;
    pop.vy = -58;
    pop.life = 0;
    pop.maxLife = 0.8;
    pop.text = text;
    pop.color = color;
    pop.scale = scale;
  }

  public update(dtSec: number): void {
    const dt = Math.min(0.05, Math.max(0, dtSec));

    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        sw.active = false;
      }
    }

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }

      if (p.kind === 'VORTEX_ATTRACT') {
        const dx = p.targetX - p.x;
        const dy = p.targetY - p.y;
        const dist = Math.hypot(dx, dy) || 1;
        const pull = 1650 * dt;
        p.vx += (dx / dist) * pull;
        p.vy += (dy / dist) * pull;
      }

      if (p.drag > 0) {
        const damp = Math.exp(-p.drag * dt);
        p.vx *= damp;
        p.vy *= damp;
      }

      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.angVel * dt;
    }

    for (const pop of this.popups) {
      if (!pop.active) continue;
      pop.life += dt;
      if (pop.life >= pop.maxLife) {
        pop.active = false;
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= Math.exp(-2.8 * dt);
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.save();

    // 1. Shockwave rings
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      const t = sw.life / sw.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      const r = sw.startRadius + (sw.endRadius - sw.startRadius) * eased;
      ctx.globalAlpha = Math.max(0, (1 - t) * 0.85);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = Math.max(1, sw.lineWidth * (1 - t * 0.6));
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 2. Pooled particles by archetype
    for (const p of this.particles) {
      if (!p.active) continue;
      const t = p.life / p.maxLife;
      const alpha = Math.max(0, 1 - t * t);
      ctx.globalAlpha = alpha;

      if (p.kind === 'VELOCITY_SPARK' || p.kind === 'VORTEX_ATTRACT') {
        const speed = Math.hypot(p.vx, p.vy);
        const angle = Math.atan2(p.vy, p.vx);
        const len = Math.min(20, Math.max(p.size * 2, speed * 0.045));
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(angle);
        ctx.strokeStyle = p.color;
        ctx.lineCap = 'round';
        ctx.lineWidth = p.size * (0.45 + 0.55 * alpha);
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.lineTo(0, 0);
        ctx.stroke();
        ctx.restore();
      } else if (p.kind === 'SHOCK_SHARD') {
        const s = p.size * (0.5 + 0.5 * alpha);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.75, 0);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.75, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'RING_PUFF') {
        const r = p.size * (1 + t * 1.9);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, 2.5 * (1 - t));
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // STAR_GLINT
        const s = p.size * Math.sin(Math.min(1, t * 2.4) * (Math.PI * 0.5)) * (1 - t * 0.4);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -s * 1.6);
        ctx.lineTo(s * 0.42, -s * 0.42);
        ctx.lineTo(s * 1.6, 0);
        ctx.lineTo(s * 0.42, s * 0.42);
        ctx.lineTo(0, s * 1.6);
        ctx.lineTo(-s * 0.42, s * 0.42);
        ctx.lineTo(-s * 1.6, 0);
        ctx.lineTo(-s * 0.42, -s * 0.42);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // 3. Elastic Popups
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const pop of this.popups) {
      if (!pop.active) continue;
      const t = pop.life / pop.maxLife;
      const popEnvelope =
        t < 0.18
          ? 0.55 + (t / 0.18) * 0.63
          : t < 0.34
            ? 1.18 - ((t - 0.18) / 0.16) * 0.18
            : 1.0;
      const alpha = Math.max(0, 1 - Math.pow(t, 1.9));
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${Math.round(15 * pop.scale * popEnvelope)}px Inter, ui-monospace, monospace`;
      ctx.strokeStyle = '#070510';
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }

    ctx.restore();
  }

  private emit(opts: {
    readonly kind: ParticleKind;
    readonly x: number;
    readonly y: number;
    readonly vx: number;
    readonly vy: number;
    readonly targetX?: number;
    readonly targetY?: number;
    readonly gravity: number;
    readonly drag?: number;
    readonly angle?: number;
    readonly angVel?: number;
    readonly maxLife: number;
    readonly size: number;
    readonly color: string;
  }): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particles.length;
    if (!p) return;
    p.active = true;
    p.kind = opts.kind;
    p.x = opts.x;
    p.y = opts.y;
    p.vx = opts.vx;
    p.vy = opts.vy;
    p.targetX = opts.targetX ?? opts.x;
    p.targetY = opts.targetY ?? opts.y;
    p.gravity = opts.gravity;
    p.drag = opts.drag ?? 0;
    p.angle = opts.angle ?? 0;
    p.angVel = opts.angVel ?? 0;
    p.life = 0;
    p.maxLife = opts.maxLife;
    p.size = opts.size;
    p.color = opts.color;
  }
}
