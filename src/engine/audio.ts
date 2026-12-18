/**
 * Procedural Web Audio Club Beat & Slapstick SFX synthesizer.
 */
export class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private musicEnabled = true;
  private backgroundSuspended = false;
  private beatTimer: number | null = null;
  private beatStep = 0;
  private feverLevel = 1;
  private inShift = false;

  public isSfxEnabled(): boolean {
    return this.sfxEnabled;
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    this.syncPower();
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    this.syncBeatLoop();
  }

  public setSuspendedForBackground(suspended: boolean): void {
    this.backgroundSuspended = suspended;
    this.syncPower();
  }

  public setShiftMusicState(active: boolean, feverMultiplier = 1): void {
    this.inShift = active;
    this.feverLevel = feverMultiplier;
    this.syncBeatLoop();
  }

  public unlock(): void {
    if (!this.sfxEnabled && !this.musicEnabled) return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended' && !this.backgroundSuspended) {
      void ctx.resume();
    }
    this.syncBeatLoop();
  }

  public playRulePopup(): void {
    this.sweep(520, 780, 0.08, 'triangle', 0.1);
  }

  public playRuleRip(): void {
    this.sweep(660, 180, 0.12, 'sawtooth', 0.09);
    this.sweep(480, 880, 0.09, 'triangle', 0.1, 0.08);
  }

  public playAdmit(combo: number): void {
    const pitch = 440 * Math.pow(1.06, Math.min(combo, 10));
    this.sweep(pitch, pitch * 1.35, 0.09, 'sine', 0.12);
  }

  public playBounceYeet(): void {
    this.sweep(340, 110, 0.14, 'triangle', 0.15);
    this.sweep(180, 420, 0.08, 'sine', 0.08, 0.04);
  }

  public playVipFanfare(): void {
    this.sweep(523.25, 659.25, 0.08, 'triangle', 0.13, 0);
    this.sweep(659.25, 783.99, 0.08, 'triangle', 0.13, 0.06);
    this.sweep(783.99, 1046.5, 0.16, 'sine', 0.16, 0.12);
  }

  public playRecordScratch(): void {
    this.sweep(420, 75, 0.22, 'sawtooth', 0.18);
    this.sweep(260, 55, 0.26, 'square', 0.1, 0.05);
  }

  public playShiftClear(): void {
    this.sweep(523.25, 523.25, 0.09, 'triangle', 0.12, 0);
    this.sweep(659.25, 659.25, 0.1, 'triangle', 0.12, 0.08);
    this.sweep(783.99, 1046.5, 0.2, 'sine', 0.15, 0.16);
  }

  public playUiClick(): void {
    this.sweep(420, 560, 0.035, 'sine', 0.06);
  }

  public dispose(): void {
    if (this.beatTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.beatTimer);
      this.beatTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  private syncPower(): void {
    if (!this.ctx) return;
    const shouldRun = !this.backgroundSuspended && (this.sfxEnabled || this.musicEnabled);
    if (!shouldRun && this.ctx.state === 'running') {
      void this.ctx.suspend();
    } else if (shouldRun && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.syncBeatLoop();
  }

  private syncBeatLoop(): void {
    if (typeof window === 'undefined') return;
    const shouldBeat = this.inShift && this.musicEnabled && !this.backgroundSuspended;

    if (!shouldBeat) {
      if (this.beatTimer !== null) {
        window.clearInterval(this.beatTimer);
        this.beatTimer = null;
      }
      return;
    }

    if (this.beatTimer === null) {
      this.beatTimer = window.setInterval(() => {
        this.triggerBeatStep();
      }, 250); // 120 BPM 8th-note pulse
    }
  }

  private triggerBeatStep(): void {
    if (!this.musicEnabled || this.backgroundSuspended) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const step = this.beatStep % 8;
    this.beatStep += 1;

    // Kick on 0, 2, 4, 6
    if (step % 2 === 0) {
      this.rawTone(ctx, 110, 42, 0.09, 'sine', 0.055);
    }
    // Bassline off-beat on 1, 3, 5, 7 when Fever >= 2
    if (step % 2 === 1 && this.feverLevel >= 2) {
      const bassNote = step === 7 ? 73.42 : 55;
      this.rawTone(ctx, bassNote, bassNote * 0.96, 0.08, 'triangle', 0.035);
    }
    // Synth arpeggio accent when Fever >= 3
    if (this.feverLevel >= 3 && (step === 2 || step === 6)) {
      const hi = step === 2 ? 440 : 523.25;
      this.rawTone(ctx, hi, hi * 1.02, 0.06, 'sine', 0.025);
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      this.ctx = new AudioCtor();
    }
    return this.ctx;
  }

  private sweep(
    startFreq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType,
    gainPeak: number,
    delaySec = 0,
  ): void {
    if (!this.sfxEnabled || this.backgroundSuspended) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    this.rawTone(ctx, startFreq, endFreq, durationSec, type, gainPeak, delaySec);
  }

  private rawTone(
    ctx: AudioContext,
    startFreq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType,
    gainPeak: number,
    delaySec = 0,
  ): void {
    const startTime = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + durationSec);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.01);
  }
}
