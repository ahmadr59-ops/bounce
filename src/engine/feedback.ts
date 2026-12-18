export interface FeedbackState {
  readonly shakeX: number;
  readonly shakeY: number;
  readonly leadX: number;
  readonly leadY: number;
  readonly zoom: number;
  readonly cardScale: number;
  readonly cardOffsetX: number;
  readonly cardOffsetY: number;
  readonly retrySweepProgress: number;
  readonly flashColor: string | null;
  readonly flashAlpha: number;
}

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dtSec: number,
): [number, number] {
  const accel = (target - value) * stiffness - velocity * damping;
  const nextVel = velocity + accel * dtSec;
  const nextVal = value + nextVel * dtSec;
  return [nextVal, nextVel];
}

export class FeedbackController {
  // Trauma & Directional Recoil Shake
  private trauma = 0;
  private recoilX = 0;
  private recoilY = 0;
  private recoilVx = 0;
  private recoilVy = 0;
  private phase = 0;

  // Camera Lead & Zoom Springs
  private leadX = 0;
  private leadY = 0;
  private leadVx = 0;
  private leadVy = 0;
  private targetLeadX = 0;
  private targetLeadY = 0;

  private zoom = 1;
  private zoomVel = 0;
  private targetZoom = 1;

  // Guest Card Spawn & Cancel Snapback Springs
  private cardScale = 1;
  private cardScaleVel = 0;
  private cardOffsetX = 0;
  private cardOffsetY = 0;
  private cardOffsetVx = 0;
  private cardOffsetVy = 0;

  // Hitstop, Flash & Instant Retry Sweep
  private hitstopRemainingSec = 0;
  private retrySweepTimer = 0;
  private readonly retrySweepDuration = 0.18;
  private flashColor: string | null = null;
  private flashAlpha = 0;
  private reducedMotion = false;

  public setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
    if (enabled) {
      this.trauma = 0;
      this.recoilX = 0;
      this.recoilY = 0;
      this.recoilVx = 0;
      this.recoilVy = 0;
      this.leadX = 0;
      this.leadY = 0;
      this.leadVx = 0;
      this.leadVy = 0;
      this.zoom = 1;
      this.zoomVel = 0;
      this.hitstopRemainingSec = 0;
      this.flashAlpha = Math.min(this.flashAlpha, 0.08);
    }
  }

  public isHitstopped(): boolean {
    return !this.reducedMotion && this.hitstopRemainingSec > 0;
  }

  public triggerHitstop(durationMs: number): void {
    if (this.reducedMotion) return;
    const clampedSec = Math.min(0.045, Math.max(0, durationMs / 1000));
    this.hitstopRemainingSec = Math.max(this.hitstopRemainingSec, clampedSec);
  }

  public setCameraTargets(targetLeadX: number, targetLeadY: number, targetZoom: number): void {
    if (this.reducedMotion) {
      this.targetLeadX = 0;
      this.targetLeadY = 0;
      this.targetZoom = 1;
      return;
    }
    this.targetLeadX = Math.max(-24, Math.min(24, targetLeadX));
    this.targetLeadY = Math.max(-20, Math.min(20, targetLeadY));
    this.targetZoom = Math.max(0.98, Math.min(1.055, targetZoom));
  }

  public punchZoom(delta: number): void {
    if (this.reducedMotion) return;
    this.zoomVel += delta * 14;
  }

  public triggerCardSpawn(): void {
    if (this.reducedMotion) {
      this.cardScale = 1;
      this.cardScaleVel = 0;
      return;
    }
    this.cardScale = 0.8;
    this.cardScaleVel = 3.4;
    this.cardOffsetX = 0;
    this.cardOffsetY = 14;
    this.cardOffsetVx = 0;
    this.cardOffsetVy = -90;
  }

  public triggerDragSnapback(fromDx: number, fromDy: number): void {
    if (this.reducedMotion) {
      this.cardOffsetX = 0;
      this.cardOffsetY = 0;
      return;
    }
    this.cardOffsetX = Math.max(-110, Math.min(110, fromDx * 0.9));
    this.cardOffsetY = Math.max(-110, Math.min(110, fromDy * 0.9));
    this.cardOffsetVx = -this.cardOffsetX * 3.5;
    this.cardOffsetVy = -this.cardOffsetY * 3.5;
  }

  public triggerRetrySweep(): void {
    this.retrySweepTimer = this.reducedMotion ? 0 : this.retrySweepDuration;
  }

  public addShake(amount: number): void {
    if (this.reducedMotion) return;
    const norm = Math.max(0, Math.min(1, amount / 12));
    this.trauma = Math.max(this.trauma, norm);
  }

  public addDirectionalShake(dirX: number, dirY: number, traumaAmount: number): void {
    if (this.reducedMotion) return;
    this.trauma = Math.min(1, Math.max(this.trauma, traumaAmount));
    const len = Math.hypot(dirX, dirY) || 1;
    this.recoilVx += (dirX / len) * traumaAmount * 140;
    this.recoilVy += (dirY / len) * traumaAmount * 140;
  }

  public triggerFlash(color: string, alpha: number): void {
    this.flashColor = color;
    const cap = this.reducedMotion ? 0.08 : 0.42;
    this.flashAlpha = Math.min(cap, Math.max(0, alpha));
  }

  public reset(): void {
    this.trauma = 0;
    this.recoilX = 0;
    this.recoilY = 0;
    this.recoilVx = 0;
    this.recoilVy = 0;
    this.leadX = 0;
    this.leadY = 0;
    this.leadVx = 0;
    this.leadVy = 0;
    this.targetLeadX = 0;
    this.targetLeadY = 0;
    this.zoom = 1;
    this.zoomVel = 0;
    this.targetZoom = 1;
    this.cardScale = 1;
    this.cardScaleVel = 0;
    this.cardOffsetX = 0;
    this.cardOffsetY = 0;
    this.cardOffsetVx = 0;
    this.cardOffsetVy = 0;
    this.hitstopRemainingSec = 0;
    this.flashColor = null;
    this.flashAlpha = 0;
  }

  public update(dtSec: number): FeedbackState {
    const dt = Math.min(0.05, Math.max(0, dtSec));

    if (this.hitstopRemainingSec > 0) {
      this.hitstopRemainingSec = Math.max(0, this.hitstopRemainingSec - dt);
    }

    if (this.retrySweepTimer > 0) {
      this.retrySweepTimer = Math.max(0, this.retrySweepTimer - dt);
    }

    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 3.1);
      if (this.flashAlpha === 0) this.flashColor = null;
    }

    let shakeX = 0;
    let shakeY = 0;

    if (!this.reducedMotion) {
      [this.leadX, this.leadVx] = stepSpring(this.leadX, this.leadVx, this.targetLeadX, 210, 22, dt);
      [this.leadY, this.leadVy] = stepSpring(this.leadY, this.leadVy, this.targetLeadY, 210, 22, dt);
      [this.zoom, this.zoomVel] = stepSpring(this.zoom, this.zoomVel, this.targetZoom, 180, 20, dt);

      [this.cardScale, this.cardScaleVel] = stepSpring(
        this.cardScale,
        this.cardScaleVel,
        1,
        320,
        21,
        dt,
      );
      [this.cardOffsetX, this.cardOffsetVx] = stepSpring(
        this.cardOffsetX,
        this.cardOffsetVx,
        0,
        290,
        22,
        dt,
      );
      [this.cardOffsetY, this.cardOffsetVy] = stepSpring(
        this.cardOffsetY,
        this.cardOffsetVy,
        0,
        290,
        22,
        dt,
      );
      [this.recoilX, this.recoilVx] = stepSpring(this.recoilX, this.recoilVx, 0, 260, 19, dt);
      [this.recoilY, this.recoilVy] = stepSpring(this.recoilY, this.recoilVy, 0, 260, 19, dt);

      if (this.trauma > 0.005) {
        this.phase += dt * 78;
        const mag = this.trauma * this.trauma * 13;
        shakeX = Math.sin(this.phase * 1.9) * mag + this.recoilX;
        shakeY = Math.cos(this.phase * 2.5) * mag + this.recoilY;
        this.trauma = Math.max(0, this.trauma - dt * 2.4);
      } else {
        this.trauma = 0;
        shakeX = this.recoilX;
        shakeY = this.recoilY;
      }
    } else {
      this.leadX = 0;
      this.leadY = 0;
      this.zoom = 1;
      this.cardScale = 1;
      this.cardOffsetX = 0;
      this.cardOffsetY = 0;
      this.trauma = 0;
    }

    const retrySweepProgress =
      this.retrySweepTimer > 0 ? 1 - this.retrySweepTimer / this.retrySweepDuration : 0;

    return {
      shakeX,
      shakeY,
      leadX: this.leadX,
      leadY: this.leadY,
      zoom: this.zoom,
      cardScale: this.cardScale,
      cardOffsetX: this.cardOffsetX,
      cardOffsetY: this.cardOffsetY,
      retrySweepProgress,
      flashColor: this.flashColor,
      flashAlpha: this.flashAlpha,
    };
  }
}
