export class HapticsController {
  private enabled = true;
  private lastCommitMs = 0;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.vibrate(0);
  }

  public tap(): void {
    this.vibrate(10);
  }

  public commitTick(): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastCommitMs < 90) return;
    this.lastCommitMs = now;
    this.vibrate(6);
  }

  public admit(): void {
    this.vibrate(12);
  }

  public bounce(): void {
    this.vibrate([14, 12, 22]);
  }

  public vip(): void {
    this.vibrate([14, 12, 24, 12, 30]);
  }

  public clutchSave(): void {
    this.vibrate([10, 14, 22]);
  }

  public feverUp(): void {
    this.vibrate([12, 12, 24]);
  }

  public mistake(): void {
    this.vibrate([45, 25, 60]);
  }

  public clear(): void {
    this.vibrate([16, 18, 28]);
  }

  private vibrate(pattern: number | number[]): void {
    if (!this.enabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore browser permission denial
      }
    }
  }
}
