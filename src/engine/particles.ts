import { BALANCE } from '../config/balance.config';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  life: number;
  maxLife: number;
  size: number;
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
  private readonly popups: FloatingPopup[];
  private particleCursor = 0;
  private popupCursor = 0;

  constructor() {
    this.particles = Array.from({ length: BALANCE.renderer.maxParticles }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      gravity: 0,
      life: 0,
      maxLife: 1,
      size: 3,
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
    for (const pop of this.popups) pop.active = false;
  }

  public spawnAdmitBurst(x: number, y: number, color: string): void {
    for (let i = 0; i < 12; i++) {
      const a = -0.7 + (i / 12) * 1.4;
      const spd = 90 + (i % 4) * 45;
      this.emit(x, y, Math.cos(a) * spd, Math.sin(a) * spd - 30, 120, 0.45, 3, color);
    }
  }

  public spawnYeetCloud(x: number, y: number, color: string): void {
    for (let i = 0; i < 16; i++) {
      const a = Math.PI - 0.8 + (i / 16) * 1.6;
      const spd = 110 + (i % 5) * 42;
      this.emit(x, y, Math.cos(a) * spd, Math.sin(a) * spd - 45, 220, 0.5, 3.2, color);
    }
  }

  public spawnVipConfetti(x: number, y: number): void {
    const palette = ['#ffd166', '#ff2e93', '#00f5d4', '#c084fc', '#ffffff'] as const;
    for (let i = 0; i < 24; i++) {
      const a = -Math.PI * 0.85 + (i / 24) * Math.PI * 0.7;
      const spd = 140 + (i % 6) * 45;
      this.emit(
        x,
        y,
        Math.cos(a) * spd,
        Math.sin(a) * spd - 40,
        320,
        0.75,
        3.5,
        palette[i % palette.length] ?? '#ffd166',
      );
    }
  }

  public spawnMistakeBurst(x: number, y: number): void {
    for (let i = 0; i < 18; i++) {
      const a = (Math.PI * 2 * i) / 18;
      const spd = 120 + (i % 3) * 50;
      this.emit(x, y, Math.cos(a) * spd, Math.sin(a) * spd, 180, 0.5, 3.4, '#ff3366');
    }
  }

  public spawnPopup(x: number, y: number, text: string, color: string, scale = 1): void {
    const pop = this.popups[this.popupCursor];
    this.popupCursor = (this.popupCursor + 1) % this.popups.length;
    if (!pop) return;
    pop.active = true;
    pop.x = x;
    pop.y = y;
    pop.vy = -52;
    pop.life = 0;
    pop.maxLife = 0.78;
    pop.text = text;
    pop.color = color;
    pop.scale = scale;
  }

  public update(dtSec: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dtSec;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dtSec;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
    }

    for (const pop of this.popups) {
      if (!pop.active) continue;
      pop.life += dtSec;
      if (pop.life >= pop.maxLife) {
        pop.active = false;
        continue;
      }
      pop.y += pop.vy * dtSec;
      pop.vy *= 0.94;
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const pop of this.popups) {
      if (!pop.active) continue;
      const alpha = Math.max(0, 1 - Math.pow(pop.life / pop.maxLife, 1.8));
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${Math.round(15 * pop.scale)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.fillStyle = '#070510';
      ctx.fillText(pop.text, pop.x + 1.5, pop.y + 1.5);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;
  }

  private emit(
    x: number,
    y: number,
    vx: number,
    vy: number,
    gravity: number,
    maxLife: number,
    size: number,
    color: string,
  ): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particles.length;
    if (!p) return;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.gravity = gravity;
    p.life = 0;
    p.maxLife = maxLife;
    p.size = size;
    p.color = color;
  }
}
