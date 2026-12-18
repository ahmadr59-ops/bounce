import type { SwipeDirection } from '../core/types';

export const PENTATONIC_CLUB_SCALE_HZ: readonly number[] = [
  587.33, // D5
  698.46, // F5
  783.99, // G5
  880.0, // A5
  1046.5, // C6
  1174.66, // D6
  1396.91, // F6
  1567.98, // G6
  1760.0, // A6
  2093.0, // C7
];

export interface AudioDiagnostics {
  readonly graphInitialized: boolean;
  readonly sharedBufferCount: number;
  readonly compressorActive: boolean;
  readonly convolverActive: boolean;
  readonly sfxEnabled: boolean;
  readonly musicEnabled: boolean;
  readonly feverLevel: number;
  readonly ambientTension: number;
  readonly lastNoteHz: number;
}

interface AudioMasteringBus {
  readonly ctx: AudioContext;
  readonly eqLow: BiquadFilterNode;
  readonly eqHigh: BiquadFilterNode;
  readonly compressor: DynamicsCompressorNode;
  readonly masterGain: GainNode;
  readonly sfxDryBus: GainNode;
  readonly musicBus: GainNode;
  readonly reverbSend: GainNode;
  readonly convolver: ConvolverNode;
  readonly reverbReturn: GainNode;
  readonly sharedNoiseBuffer: AudioBuffer;
}

interface ToneLayerOptions {
  readonly startFreq: number;
  readonly endFreq?: number;
  readonly durationSec: number;
  readonly type: OscillatorType;
  readonly gainPeak: number;
  readonly attackSec?: number;
  readonly delaySec?: number;
  readonly reverbSend?: number;
  readonly pan?: number;
  readonly filterType?: BiquadFilterType;
  readonly filterFreq?: number;
  readonly filterEndFreq?: number;
  readonly filterQ?: number;
  readonly targetBus?: 'sfx' | 'music';
}

interface NoiseLayerOptions {
  readonly durationSec: number;
  readonly filterType: BiquadFilterType;
  readonly startFreq: number;
  readonly endFreq?: number;
  readonly q?: number;
  readonly gainPeak: number;
  readonly attackSec?: number;
  readonly delaySec?: number;
  readonly reverbSend?: number;
  readonly pan?: number;
  readonly targetBus?: 'sfx' | 'music';
}

const JITTER_PATTERN: readonly number[] = [0.0, 0.42, -0.35, 0.78, -0.62, 0.21, -0.84, 0.56];

/**
 * Studio-grade Procedural Web Audio Engine:
 * - Mastering chain: Low/High Shelf EQ -> DynamicsCompressor -> Master Gain
 * - Synthesized stereo ConvolverNode reverb (single pre-baked 0.42s impulse response)
 * - Single shared 1.0s deterministic LCG noise buffer (zero per-event buffer allocation)
 * - Multi-layered transient + tonal body + filtered noise synthesis with micro-pitch jitter
 * - D-Minor Pentatonic harmonic combo ladder + adaptive club ambient soundscape & 120-BPM groove
 */
export class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private bus: AudioMasteringBus | null = null;
  private sfxEnabled = true;
  private musicEnabled = true;
  private backgroundSuspended = false;
  private beatTimer: number | null = null;
  private beatStep = 0;
  private feverLevel = 1;
  private inShift = false;
  private jitterCursor = 0;
  private lastCommitTickMs = 0;
  private lastNoteHz = 0;
  private lastTension = 0;
  private sharedBufferCount = 0;

  private ambientOscSub: OscillatorNode | null = null;
  private ambientOscFifth: OscillatorNode | null = null;
  private ambientOscPad: OscillatorNode | null = null;
  private ambientLfo: OscillatorNode | null = null;
  private ambientLfoGain: GainNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private ambientGain: GainNode | null = null;

  public isSfxEnabled(): boolean {
    return this.sfxEnabled;
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public getDiagnostics(): AudioDiagnostics {
    return {
      graphInitialized: this.bus !== null,
      sharedBufferCount: this.sharedBufferCount,
      compressorActive: this.bus?.compressor !== undefined,
      convolverActive: this.bus?.convolver !== undefined,
      sfxEnabled: this.sfxEnabled,
      musicEnabled: this.musicEnabled,
      feverLevel: this.feverLevel,
      ambientTension: this.lastTension,
      lastNoteHz: this.lastNoteHz,
    };
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    this.syncPower();
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    this.syncAmbientState();
    this.syncBeatLoop();
  }

  public setSuspendedForBackground(suspended: boolean): void {
    this.backgroundSuspended = suspended;
    this.syncPower();
  }

  public setShiftMusicState(active: boolean, feverMultiplier = 1): void {
    this.inShift = active;
    this.feverLevel = Math.max(1, feverMultiplier);
    this.syncAmbientState();
    this.syncBeatLoop();
  }

  public setAmbientTension(tension01: number): void {
    const clamped = Math.max(0, Math.min(1, tension01));
    if (Math.abs(clamped - this.lastTension) < 0.025) return;
    this.lastTension = clamped;
    this.syncAmbientState();
  }

  public unlock(): void {
    if (!this.sfxEnabled && !this.musicEnabled) return;
    const g = this.ensureGraph();
    if (!g) return;
    if (g.ctx.state === 'suspended' && !this.backgroundSuspended) {
      void g.ctx.resume();
    }
    this.ensureAmbientBed(g);
    this.syncAmbientState();
    this.syncBeatLoop();
  }

  public playUiClick(): void {
    const g = this.readySfx();
    if (!g) return;
    const f = this.jitter(840, 0.026);
    this.triggerNoiseLayer(g, {
      durationSec: 0.015,
      filterType: 'bandpass',
      startFreq: 2700,
      endFreq: 1900,
      q: 2.4,
      gainPeak: 0.042,
      reverbSend: 0.08,
    });
    this.triggerToneLayer(g, {
      startFreq: f,
      endFreq: f * 0.72,
      durationSec: 0.042,
      type: 'triangle',
      gainPeak: 0.055,
      reverbSend: 0.14,
    });
  }

  public playCommitTick(dir: SwipeDirection): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastCommitTickMs < 75) return;
    this.lastCommitTickMs = nowMs;

    const g = this.readySfx();
    if (!g) return;
    const base = dir === 'LEFT' ? 360 : dir === 'UP' ? 880 : 587.33;
    const pan = dir === 'LEFT' ? -0.22 : dir === 'RIGHT' ? 0.22 : 0;
    const f = this.jitter(base, 0.018);

    this.triggerNoiseLayer(g, {
      durationSec: 0.012,
      filterType: 'highpass',
      startFreq: 3000,
      gainPeak: 0.038,
      reverbSend: 0.06,
      pan,
    });
    this.triggerToneLayer(g, {
      startFreq: f,
      endFreq: f * 1.05,
      durationSec: 0.028,
      type: 'sine',
      gainPeak: 0.04,
      reverbSend: 0.12,
      pan,
    });
  }

  public playRulePopup(): void {
    const g = this.readySfx();
    if (!g) return;
    const d5 = this.jitter(587.33, 0.018);
    const a5 = d5 * 1.498;
    // Brushed stone slide + warm fifth chime
    this.triggerNoiseLayer(g, {
      durationSec: 0.075,
      filterType: 'bandpass',
      startFreq: 450,
      endFreq: 1500,
      q: 1.5,
      gainPeak: 0.05,
      reverbSend: 0.2,
    });
    this.triggerToneLayer(g, {
      startFreq: d5,
      endFreq: d5 * 1.01,
      durationSec: 0.12,
      type: 'triangle',
      gainPeak: 0.095,
      reverbSend: 0.28,
    });
    this.triggerToneLayer(g, {
      startFreq: a5,
      endFreq: a5 * 1.005,
      durationSec: 0.16,
      type: 'sine',
      gainPeak: 0.075,
      delaySec: 0.045,
      reverbSend: 0.34,
    });
  }

  public playRuleRip(): void {
    const g = this.readySfx();
    if (!g) return;
    const g4 = this.jitter(392.0, 0.022);
    // Swept paper-shear noise + woody snap + crisp replacement chime
    this.triggerNoiseLayer(g, {
      durationSec: 0.11,
      filterType: 'bandpass',
      startFreq: 2400,
      endFreq: 620,
      q: 1.6,
      gainPeak: 0.085,
      reverbSend: 0.18,
    });
    this.triggerToneLayer(g, {
      startFreq: g4,
      endFreq: 150,
      durationSec: 0.09,
      type: 'triangle',
      gainPeak: 0.085,
      reverbSend: 0.12,
    });
    this.triggerToneLayer(g, {
      startFreq: 523.25,
      endFreq: 783.99,
      durationSec: 0.13,
      type: 'triangle',
      gainPeak: 0.09,
      delaySec: 0.075,
      filterType: 'lowpass',
      filterFreq: 2800,
      reverbSend: 0.32,
    });
  }

  public playAdmit(combo: number): void {
    const g = this.readySfx();
    if (!g) return;
    const idx = Math.max(0, Math.min(PENTATONIC_CLUB_SCALE_HZ.length - 1, Math.max(1, combo) - 1));
    const rawNote = PENTATONIC_CLUB_SCALE_HZ[idx] ?? 587.33;
    const fundamental = this.jitter(rawNote, 0.018);
    this.lastNoteHz = fundamental;
    const wet = Math.min(0.46, 0.24 + idx * 0.022);

    // Subtle glass-air transient + warm triangle body + shimmering fifth overtone
    this.triggerNoiseLayer(g, {
      durationSec: 0.028,
      filterType: 'bandpass',
      startFreq: 2200,
      endFreq: 3800,
      q: 1.8,
      gainPeak: 0.04,
      reverbSend: wet,
      pan: 0.22,
    });
    this.triggerToneLayer(g, {
      startFreq: fundamental,
      endFreq: fundamental * 1.008,
      durationSec: 0.14,
      type: 'triangle',
      gainPeak: 0.11,
      filterType: 'lowpass',
      filterFreq: 3600,
      reverbSend: wet,
      pan: 0.22,
    });
    this.triggerToneLayer(g, {
      startFreq: fundamental * 1.5,
      endFreq: fundamental * 1.5,
      durationSec: 0.16,
      type: 'sine',
      gainPeak: 0.055,
      delaySec: 0.016,
      reverbSend: Math.min(0.5, wet + 0.06),
      pan: 0.28,
    });
  }

  public playBounceYeet(): void {
    const g = this.readySfx();
    if (!g) return;
    const punch = this.jitter(148, 0.026);
    // Sub punch + cloth slap transient + left-panned Doppler drop
    this.triggerToneLayer(g, {
      startFreq: punch,
      endFreq: 44,
      durationSec: 0.16,
      type: 'sine',
      gainPeak: 0.16,
      reverbSend: 0.15,
      pan: -0.22,
    });
    this.triggerNoiseLayer(g, {
      durationSec: 0.09,
      filterType: 'bandpass',
      startFreq: 1100,
      endFreq: 320,
      q: 1.2,
      gainPeak: 0.085,
      reverbSend: 0.2,
      pan: -0.3,
    });
    this.triggerToneLayer(g, {
      startFreq: 480,
      endFreq: 118,
      durationSec: 0.17,
      type: 'triangle',
      gainPeak: 0.1,
      delaySec: 0.02,
      filterType: 'lowpass',
      filterFreq: 1800,
      reverbSend: 0.24,
      pan: -0.34,
    });
  }

  public playVipFanfare(): void {
    const g = this.readySfx();
    if (!g) return;
    const chord = [587.33, 698.46, 880.0, 1174.66] as const; // D5, F5, A5, D6
    this.triggerNoiseLayer(g, {
      durationSec: 0.14,
      filterType: 'highpass',
      startFreq: 3200,
      gainPeak: 0.036,
      reverbSend: 0.45,
    });
    for (let i = 0; i < chord.length; i++) {
      const f = this.jitter(chord[i] ?? 587.33, 0.012);
      this.triggerToneLayer(g, {
        startFreq: f,
        endFreq: f * 1.005,
        durationSec: 0.28 + i * 0.04,
        type: i % 2 === 0 ? 'triangle' : 'sawtooth',
        gainPeak: 0.075,
        delaySec: i * 0.055,
        filterType: 'lowpass',
        filterFreq: 2600 + i * 450,
        reverbSend: 0.48,
      });
      this.triggerToneLayer(g, {
        startFreq: f * 2,
        endFreq: f * 2,
        durationSec: 0.2,
        type: 'sine',
        gainPeak: 0.028,
        delaySec: i * 0.055 + 0.015,
        reverbSend: 0.52,
      });
    }
  }

  public playClutchSave(combo: number): void {
    const g = this.readySfx();
    if (!g) return;
    const idx = Math.max(0, Math.min(PENTATONIC_CLUB_SCALE_HZ.length - 1, Math.max(1, combo) - 1));
    const note = this.jitter(PENTATONIC_CLUB_SCALE_HZ[idx] ?? 783.99, 0.015);
    this.triggerNoiseLayer(g, {
      durationSec: 0.035,
      filterType: 'highpass',
      startFreq: 3500,
      gainPeak: 0.05,
      reverbSend: 0.35,
    });
    this.triggerToneLayer(g, {
      startFreq: note,
      endFreq: note * 1.01,
      durationSec: 0.16,
      type: 'sine',
      gainPeak: 0.095,
      reverbSend: 0.42,
    });
    this.triggerToneLayer(g, {
      startFreq: note * 2,
      endFreq: note * 2,
      durationSec: 0.22,
      type: 'triangle',
      gainPeak: 0.055,
      delaySec: 0.03,
      filterType: 'lowpass',
      filterFreq: 4200,
      reverbSend: 0.48,
    });
  }

  public playFeverUp(feverMultiplier: number): void {
    const g = this.readySfx();
    if (!g) return;
    const notes = [293.66, 440.0, 587.33, 698.46] as const;
    const topIdx = Math.min(notes.length - 1, Math.max(1, feverMultiplier));
    this.triggerNoiseLayer(g, {
      durationSec: 0.18,
      filterType: 'bandpass',
      startFreq: 600,
      endFreq: 3200,
      q: 1.4,
      gainPeak: 0.05,
      reverbSend: 0.35,
    });
    for (let i = 0; i <= topIdx; i++) {
      const f = this.jitter(notes[i] ?? 440, 0.014);
      this.triggerToneLayer(g, {
        startFreq: f,
        endFreq: f * 1.015,
        durationSec: 0.2,
        type: 'sawtooth',
        gainPeak: 0.05,
        delaySec: i * 0.04,
        filterType: 'lowpass',
        filterFreq: 1800 + i * 500,
        reverbSend: 0.38,
      });
    }
  }

  public playRecordScratch(): void {
    const g = this.readySfx();
    if (!g) return;
    // Authentic vinyl brake friction + pitch-plunging turntable motor stop + muted thud
    this.triggerNoiseLayer(g, {
      durationSec: 0.22,
      filterType: 'bandpass',
      startFreq: 1650,
      endFreq: 210,
      q: 3.2,
      gainPeak: 0.12,
      reverbSend: 0.18,
    });
    this.triggerToneLayer(g, {
      startFreq: 340,
      endFreq: 46,
      durationSec: 0.26,
      type: 'sawtooth',
      gainPeak: 0.11,
      filterType: 'lowpass',
      filterFreq: 1600,
      filterEndFreq: 220,
      reverbSend: 0.16,
    });
    this.triggerToneLayer(g, {
      startFreq: 112,
      endFreq: 34,
      durationSec: 0.18,
      type: 'sine',
      gainPeak: 0.16,
      reverbSend: 0.1,
    });
  }

  public playShiftClear(): void {
    const g = this.readySfx();
    if (!g) return;
    // Warm D3 bass anchor + staggered D-minor-7th lounge chord
    this.triggerToneLayer(g, {
      startFreq: 146.83,
      endFreq: 146.83,
      durationSec: 0.55,
      type: 'triangle',
      gainPeak: 0.12,
      filterType: 'lowpass',
      filterFreq: 480,
      reverbSend: 0.35,
    });
    const notes = [587.33, 698.46, 880.0, 1046.5, 1174.66] as const;
    for (let i = 0; i < notes.length; i++) {
      const f = this.jitter(notes[i] ?? 587.33, 0.01);
      this.triggerToneLayer(g, {
        startFreq: f,
        endFreq: f * 1.003,
        durationSec: 0.36 + i * 0.05,
        type: 'triangle',
        gainPeak: 0.075,
        delaySec: i * 0.065,
        filterType: 'lowpass',
        filterFreq: 3200,
        reverbSend: 0.5,
      });
    }
  }

  public dispose(): void {
    if (this.beatTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.beatTimer);
      this.beatTimer = null;
    }

    const stopOsc = (osc: OscillatorNode | null): void => {
      if (!osc) return;
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Already stopped
      }
    };
    stopOsc(this.ambientOscSub);
    stopOsc(this.ambientOscFifth);
    stopOsc(this.ambientOscPad);
    stopOsc(this.ambientLfo);
    this.ambientLfoGain?.disconnect();
    this.ambientFilter?.disconnect();
    this.ambientGain?.disconnect();
    this.ambientOscSub = null;
    this.ambientOscFifth = null;
    this.ambientOscPad = null;
    this.ambientLfo = null;
    this.ambientLfoGain = null;
    this.ambientFilter = null;
    this.ambientGain = null;

    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.bus = null;
  }

  private jitter(baseHz: number, spreadRatio: number): number {
    const offset = JITTER_PATTERN[this.jitterCursor % JITTER_PATTERN.length] ?? 0;
    this.jitterCursor += 1;
    return baseHz * (1 + offset * spreadRatio);
  }

  private readySfx(): AudioMasteringBus | null {
    if (!this.sfxEnabled || this.backgroundSuspended) return null;
    const g = this.ensureGraph();
    if (!g) return null;
    if (g.ctx.state === 'suspended') {
      void g.ctx.resume();
    }
    return g;
  }

  private syncPower(): void {
    if (!this.ctx) return;
    const shouldRun = !this.backgroundSuspended && (this.sfxEnabled || this.musicEnabled);
    if (!shouldRun && this.ctx.state === 'running') {
      void this.ctx.suspend();
    } else if (shouldRun && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.syncAmbientState();
    this.syncBeatLoop();
  }

  private syncAmbientState(): void {
    if (!this.ctx || !this.ambientFilter || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    const active = this.musicEnabled && !this.backgroundSuspended;
    if (!active) {
      this.ambientGain.gain.setTargetAtTime(0.0001, now, 0.08);
      return;
    }
    const cutoff = this.inShift ? 230 + this.lastTension * 390 : 165;
    const targetGain = this.inShift ? 0.02 + this.lastTension * 0.022 : 0.016;
    this.ambientFilter.frequency.setTargetAtTime(cutoff, now, 0.16);
    this.ambientGain.gain.setTargetAtTime(targetGain, now, 0.18);
  }

  private ensureAmbientBed(g: AudioMasteringBus): void {
    if (this.ambientOscSub) return;
    const ctx = g.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(165, ctx.currentTime);
    filter.Q.setValueAtTime(1.1, ctx.currentTime);

    const ambGain = ctx.createGain();
    ambGain.gain.setValueAtTime(0.0001, ctx.currentTime);

    const oscSub = ctx.createOscillator();
    oscSub.type = 'sine';
    oscSub.frequency.setValueAtTime(73.42, ctx.currentTime); // D2

    const oscFifth = ctx.createOscillator();
    oscFifth.type = 'triangle';
    oscFifth.frequency.setValueAtTime(110.0, ctx.currentTime); // A2

    const oscPad = ctx.createOscillator();
    oscPad.type = 'triangle';
    oscPad.frequency.setValueAtTime(174.61, ctx.currentTime); // F3
    if (oscPad.detune) {
      oscPad.detune.setValueAtTime(6, ctx.currentTime);
    }

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.24, ctx.currentTime);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(34, ctx.currentTime);

    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    oscSub.connect(filter);
    oscFifth.connect(filter);
    oscPad.connect(filter);
    filter.connect(ambGain);
    ambGain.connect(g.musicBus);

    oscSub.start();
    oscFifth.start();
    oscPad.start();
    lfo.start();

    this.ambientOscSub = oscSub;
    this.ambientOscFifth = oscFifth;
    this.ambientOscPad = oscPad;
    this.ambientLfo = lfo;
    this.ambientLfoGain = lfoGain;
    this.ambientFilter = filter;
    this.ambientGain = ambGain;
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
      }, 250); // 120 BPM 8th-note groove
    }
  }

  private triggerBeatStep(): void {
    if (!this.musicEnabled || this.backgroundSuspended) return;
    const g = this.ensureGraph();
    if (!g || g.ctx.state !== 'running') return;

    const step = this.beatStep % 8;
    this.beatStep += 1;

    // Shaped Deep-House Kick on 0, 2, 4, 6
    if (step % 2 === 0) {
      this.triggerToneLayer(g, {
        startFreq: 118,
        endFreq: 41,
        durationSec: 0.11,
        type: 'sine',
        gainPeak: 0.068,
        reverbSend: 0.04,
        targetBus: 'music',
      });
      this.triggerNoiseLayer(g, {
        durationSec: 0.012,
        filterType: 'bandpass',
        startFreq: 1600,
        q: 1.5,
        gainPeak: 0.018,
        targetBus: 'music',
      });
    }

    // Filtered off-beat bass pluck + brushed hi-hat at Fever >= 2
    if (step % 2 === 1 && this.feverLevel >= 2) {
      const bassPattern = [73.42, 87.31, 98.0, 110.0] as const;
      const bass = bassPattern[(step >> 1) % bassPattern.length] ?? 73.42;
      this.triggerToneLayer(g, {
        startFreq: bass,
        endFreq: bass * 0.985,
        durationSec: 0.095,
        type: 'triangle',
        gainPeak: 0.045,
        filterType: 'lowpass',
        filterFreq: 380,
        reverbSend: 0.08,
        targetBus: 'music',
      });
      this.triggerNoiseLayer(g, {
        durationSec: 0.032,
        filterType: 'highpass',
        startFreq: 6800,
        gainPeak: 0.016,
        reverbSend: 0.18,
        targetBus: 'music',
      });
    }

    // Staccato minor-7th chord accent at Fever >= 3
    if (this.feverLevel >= 3 && (step === 2 || step === 6)) {
      const stab = step === 2 ? [293.66, 349.23, 440.0] : [349.23, 440.0, 523.25];
      for (const note of stab) {
        this.triggerToneLayer(g, {
          startFreq: note,
          endFreq: note * 1.003,
          durationSec: 0.09,
          type: 'sawtooth',
          gainPeak: 0.014,
          filterType: 'lowpass',
          filterFreq: 1350,
          reverbSend: 0.36,
          targetBus: 'music',
        });
      }
    }
  }

  private ensureGraph(): AudioMasteringBus | null {
    if (this.bus) return this.bus;
    if (typeof window === 'undefined') return null;

    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;

    const ctx = this.ctx ?? new AudioCtor();
    this.ctx = ctx;

    const eqLow = ctx.createBiquadFilter();
    eqLow.type = 'lowshelf';
    eqLow.frequency.value = 105;
    eqLow.gain.value = 2.5;

    const eqHigh = ctx.createBiquadFilter();
    eqHigh.type = 'highshelf';
    eqHigh.frequency.value = 5200;
    eqHigh.gain.value = 1.8;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 12;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.16;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.88;

    const sfxDryBus = ctx.createGain();
    sfxDryBus.gain.value = 1.0;

    const musicBus = ctx.createGain();
    musicBus.gain.value = 0.9;

    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 1.0;

    const convolver = ctx.createConvolver();
    convolver.buffer = this.buildImpulseResponse(ctx, 0.42);

    const reverbReturn = ctx.createGain();
    reverbReturn.gain.value = 0.34;

    const sharedNoiseBuffer = this.buildNoiseBuffer(ctx, 1.0);
    this.sharedBufferCount = 2; // 1 impulse response + 1 shared noise buffer

    sfxDryBus.connect(eqLow);
    musicBus.connect(eqLow);
    reverbSend.connect(convolver);
    convolver.connect(reverbReturn);
    reverbReturn.connect(eqLow);

    eqLow.connect(eqHigh);
    eqHigh.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.bus = {
      ctx,
      eqLow,
      eqHigh,
      compressor,
      masterGain,
      sfxDryBus,
      musicBus,
      reverbSend,
      convolver,
      reverbReturn,
      sharedNoiseBuffer,
    };

    return this.bus;
  }

  private buildImpulseResponse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.max(128, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(2, length, sampleRate);
    let seed = 0x7f4a7c15;
    const nextSigned = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2147483648 - 1;
    };

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const decay = Math.pow(1 - i / length, 2.75);
        data[i] = nextSigned() * decay * 0.65;
      }
      // Subtle early reflection taps for obsidian club room depth (14ms & 29ms)
      const tap1 = Math.floor(sampleRate * 0.014);
      const tap2 = Math.floor(sampleRate * 0.029);
      if (tap1 < length) data[tap1] = (data[tap1] ?? 0) + (ch === 0 ? 0.32 : 0.24);
      if (tap2 < length) data[tap2] = (data[tap2] ?? 0) + (ch === 0 ? 0.16 : 0.26);
    }
    return buffer;
  }

  private buildNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.max(256, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x9e3779b9;
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = seed / 2147483648 - 1;
    }
    return buffer;
  }

  private triggerToneLayer(g: AudioMasteringBus, opts: ToneLayerOptions): void {
    const ctx = g.ctx;
    const startTime = ctx.currentTime + (opts.delaySec ?? 0);
    const attack = opts.attackSec ?? 0.007;
    const endTime = startTime + Math.max(attack + 0.008, opts.durationSec);

    const osc = ctx.createOscillator();
    osc.type = opts.type;
    osc.frequency.setValueAtTime(Math.max(20, opts.startFreq), startTime);
    const targetFreq = Math.max(20, opts.endFreq ?? opts.startFreq);
    osc.frequency.exponentialRampToValueAtTime(targetFreq, endTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, opts.gainPeak), startTime + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, endTime);

    let lastNode: AudioNode = osc;
    let filterNode: BiquadFilterNode | null = null;
    if (opts.filterType && opts.filterFreq) {
      filterNode = ctx.createBiquadFilter();
      filterNode.type = opts.filterType;
      filterNode.Q.value = opts.filterQ ?? 1.0;
      filterNode.frequency.setValueAtTime(Math.max(30, opts.filterFreq), startTime);
      if (opts.filterEndFreq) {
        filterNode.frequency.exponentialRampToValueAtTime(Math.max(30, opts.filterEndFreq), endTime);
      }
      lastNode.connect(filterNode);
      lastNode = filterNode;
    }

    lastNode.connect(env);
    const dryDest = opts.targetBus === 'music' ? g.musicBus : g.sfxDryBus;

    let panner: StereoPannerNode | null = null;
    if (opts.pan && typeof ctx.createStereoPanner === 'function') {
      panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, opts.pan));
      env.connect(panner);
      panner.connect(dryDest);
    } else {
      env.connect(dryDest);
    }

    let sendGain: GainNode | null = null;
    if (opts.reverbSend && opts.reverbSend > 0) {
      sendGain = ctx.createGain();
      sendGain.gain.value = opts.reverbSend;
      env.connect(sendGain);
      sendGain.connect(g.reverbSend);
    }

    osc.onended = () => {
      try {
        osc.disconnect();
        filterNode?.disconnect();
        env.disconnect();
        panner?.disconnect();
        sendGain?.disconnect();
      } catch {
        // Ignore already disconnected
      }
    };

    osc.start(startTime);
    osc.stop(endTime + 0.02);
  }

  private triggerNoiseLayer(g: AudioMasteringBus, opts: NoiseLayerOptions): void {
    const ctx = g.ctx;
    const startTime = ctx.currentTime + (opts.delaySec ?? 0);
    const attack = opts.attackSec ?? 0.005;
    const endTime = startTime + Math.max(attack + 0.008, opts.durationSec);

    const src = ctx.createBufferSource();
    src.buffer = g.sharedNoiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType;
    filter.Q.value = opts.q ?? 1.2;
    filter.frequency.setValueAtTime(Math.max(40, opts.startFreq), startTime);
    if (opts.endFreq) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.endFreq), endTime);
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, opts.gainPeak), startTime + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, endTime);

    src.connect(filter);
    filter.connect(env);

    const dryDest = opts.targetBus === 'music' ? g.musicBus : g.sfxDryBus;
    let panner: StereoPannerNode | null = null;
    if (opts.pan && typeof ctx.createStereoPanner === 'function') {
      panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, opts.pan));
      env.connect(panner);
      panner.connect(dryDest);
    } else {
      env.connect(dryDest);
    }

    let sendGain: GainNode | null = null;
    if (opts.reverbSend && opts.reverbSend > 0) {
      sendGain = ctx.createGain();
      sendGain.gain.value = opts.reverbSend;
      env.connect(sendGain);
      sendGain.connect(g.reverbSend);
    }

    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        env.disconnect();
        panner?.disconnect();
        sendGain?.disconnect();
      } catch {
        // Ignore already disconnected
      }
    };

    src.start(startTime);
    src.stop(endTime + 0.02);
  }
}
