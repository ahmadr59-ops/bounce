import { BALANCE } from '../config/balance.config';
import type { GuestTraits, SwipeDirection } from '../core/types';

export const RAGDOLL_TRAIL_LENGTH = 10;

export interface FlyingGuest {
  active: boolean;
  traits: GuestTraits;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  angle: number;
  angVel: number;
  scale: number;
  alpha: number;
  life: number;
  maxLife: number;
  direction: SwipeDirection;
  trailColor: string;
  readonly trailX: Float32Array;
  readonly trailY: Float32Array;
  trailCount: number;
  trailSampleAccum: number;
}

/**
 * Detached pre-allocated pool of launched/bounced cartoon guests with fixed-capacity
 * ring-free trail coordinates so flying silhouettes leave zero-allocation trails.
 */
export class FlyingGuestPool {
  private readonly items: FlyingGuest[];
  private cursor = 0;
  private reducedMotion = false;

  constructor() {
    this.items = Array.from({ length: BALANCE.renderer.maxFlyingGuests }, () => ({
      active: false,
      traits: { body: 'ROUND', headwear: 'NONE', eyewear: 'NONE', prop: 'NONE', accentHue: 0 },
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      gravity: 0,
      angle: 0,
      angVel: 0,
      scale: 1,
      alpha: 1,
      life: 0,
      maxLife: 0.5,
      direction: 'RIGHT',
      trailColor: '#ff2e93',
      trailX: new Float32Array(RAGDOLL_TRAIL_LENGTH),
      trailY: new Float32Array(RAGDOLL_TRAIL_LENGTH),
      trailCount: 0,
      trailSampleAccum: 0,
    }));
  }

  public setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
  }

  public clear(): void {
    for (const item of this.items) {
      item.active = false;
      item.trailCount = 0;
    }
  }

  public launch(
    traits: GuestTraits,
    startX: number,
    startY: number,
    direction: SwipeDirection,
    trailColor: string,
  ): void {
    const slot = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    if (!slot) return;

    slot.active = true;
    slot.traits = traits;
    slot.x = startX;
    slot.y = startY;
    slot.angle = 0;
    slot.scale = 1;
    slot.alpha = 1;
    slot.life = 0;
    slot.direction = direction;
    slot.trailColor = trailColor;
    slot.trailCount = 1;
    slot.trailSampleAccum = 0;
    slot.trailX[0] = startX;
    slot.trailY[0] = startY;

    if (direction === 'LEFT') {
      slot.vx = -620;
      slot.vy = -290;
      slot.gravity = 920;
      slot.angVel = this.reducedMotion ? -1.5 : -9.5;
      slot.maxLife = 0.55;
    } else if (direction === 'RIGHT') {
      slot.vx = 580;
      slot.vy = -30;
      slot.gravity = 80;
      slot.angVel = this.reducedMotion ? 0 : 1.4;
      slot.maxLife = 0.36;
    } else {
      slot.vx = 0;
      slot.vy = -680;
      slot.gravity = -120;
      slot.angVel = 0;
      slot.maxLife = 0.42;
    }
  }

  public update(dtSec: number): void {
    for (const item of this.items) {
      if (!item.active) continue;
      item.life += dtSec;
      if (item.life >= item.maxLife) {
        item.active = false;
        continue;
      }
      item.vy += item.gravity * dtSec;
      item.x += item.vx * dtSec;
      item.y += item.vy * dtSec;
      item.angle += item.angVel * dtSec;

      item.trailSampleAccum += dtSec;
      if (item.trailSampleAccum >= 0.014) {
        item.trailSampleAccum = 0;
        const limit = Math.min(item.trailCount, RAGDOLL_TRAIL_LENGTH - 1);
        for (let k = limit; k > 0; k--) {
          item.trailX[k] = item.trailX[k - 1] ?? item.x;
          item.trailY[k] = item.trailY[k - 1] ?? item.y;
        }
        item.trailX[0] = item.x;
        item.trailY[0] = item.y;
        if (item.trailCount < RAGDOLL_TRAIL_LENGTH) {
          item.trailCount += 1;
        }
      }

      const t = item.life / item.maxLife;
      item.alpha = Math.max(0, 1 - t * t);
      if (item.direction === 'UP' || item.direction === 'RIGHT') {
        item.scale = Math.max(0.45, 1 - t * 0.45);
      }
    }
  }

  public getActive(): readonly FlyingGuest[] {
    return this.items.filter((it) => it.active);
  }
}
