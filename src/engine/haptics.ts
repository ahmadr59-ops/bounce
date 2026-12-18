export class HapticsController {
  private enabled = true;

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

  public admit(): void {
    this.vibrate(12);
  }

  public bounce(): void {
    this.vibrate(22);
  }

  public vip(): void {
    this.vibrate([16, 14, 24]);
  }

  public mistake(): void {
    this.vibrate([45, 25, 55]);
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
