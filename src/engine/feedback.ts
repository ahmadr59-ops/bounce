export interface FeedbackState {
  readonly shakeX: number;
  readonly shakeY: number;
  readonly flashColor: string | null;
  readonly flashAlpha: number;
}

export class FeedbackController {
  private shakeIntensity = 0;
  private flashColor: string | null = null;
  private flashAlpha = 0;
  private phase = 0;
  private reducedMotion = false;

  public setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
    if (enabled) {
      this.shakeIntensity = 0;
      this.flashAlpha = Math.min(this.flashAlpha, 0.08);
    }
  }

  public addShake(amount: number): void {
    if (this.reducedMotion) return;
    this.shakeIntensity = Math.min(14, Math.max(this.shakeIntensity, amount));
  }

  public triggerFlash(color: string, alpha: number): void {
    this.flashColor = color;
    const cap = this.reducedMotion ? 0.08 : 0.45;
    this.flashAlpha = Math.min(cap, Math.max(0, alpha));
  }

  public reset(): void {
    this.shakeIntensity = 0;
    this.flashColor = null;
    this.flashAlpha = 0;
  }

  public update(dtSec: number): FeedbackState {
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dtSec * 3.0);
      if (this.flashAlpha === 0) this.flashColor = null;
    }

    let shakeX = 0;
    let shakeY = 0;
    if (!this.reducedMotion && this.shakeIntensity > 0.05) {
      this.phase += dtSec * 65;
      shakeX = Math.sin(this.phase * 1.9) * this.shakeIntensity;
      shakeY = Math.cos(this.phase * 2.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.pow(0.015, dtSec);
    } else {
      this.shakeIntensity = 0;
    }

    return {
      shakeX,
      shakeY,
      flashColor: this.flashColor,
      flashAlpha: this.flashAlpha,
    };
  }
}
