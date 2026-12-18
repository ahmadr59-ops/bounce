import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PENTATONIC_CLUB_SCALE_HZ, ProceduralAudio } from '../../src/engine/audio';

function createFakeAudioParam(initial = 0) {
  const calls: Array<{ method: string; args: number[] }> = [];
  return {
    value: initial,
    calls,
    setValueAtTime: vi.fn((v: number, t: number) => calls.push({ method: 'set', args: [v, t] })),
    linearRampToValueAtTime: vi.fn((v: number, t: number) =>
      calls.push({ method: 'lin', args: [v, t] }),
    ),
    exponentialRampToValueAtTime: vi.fn((v: number, t: number) =>
      calls.push({ method: 'exp', args: [v, t] }),
    ),
    setTargetAtTime: vi.fn((v: number, t: number, tc: number) =>
      calls.push({ method: 'target', args: [v, t, tc] }),
    ),
  };
}

function createFakeNode() {
  return {
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
}

function installFakeAudioContext() {
  const stats = {
    buffersCreated: 0,
    convolvers: 0,
    compressors: 0,
    filters: [] as Array<{ type: string; frequency: ReturnType<typeof createFakeAudioParam>; gain: ReturnType<typeof createFakeAudioParam> }>,
    oscillators: 0,
    noiseSources: 0,
    lastAmbFilterCutoff: 0,
    lastAmbGain: 0,
    closed: false,
    suspended: false,
  };

  class FakeAudioContext {
    public state: 'running' | 'suspended' = 'running';
    public currentTime = 1.0;
    public sampleRate = 44100;
    public destination = createFakeNode();

    public resume = vi.fn(async () => {
      this.state = 'running';
    });
    public suspend = vi.fn(async () => {
      this.state = 'suspended';
      stats.suspended = true;
    });
    public close = vi.fn(async () => {
      stats.closed = true;
    });

    public createBuffer(channels: number, length: number, sampleRate: number) {
      stats.buffersCreated += 1;
      const chData = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData: (c: number) => chData[c] ?? new Float32Array(length),
      };
    }

    public createGain() {
      const node = { ...createFakeNode(), gain: createFakeAudioParam(1) };
      return node;
    }

    public createBiquadFilter() {
      const node = {
        ...createFakeNode(),
        type: 'lowpass',
        frequency: createFakeAudioParam(350),
        Q: createFakeAudioParam(1),
        gain: createFakeAudioParam(0),
      };
      stats.filters.push(node);
      return node;
    }

    public createDynamicsCompressor() {
      stats.compressors += 1;
      return {
        ...createFakeNode(),
        threshold: createFakeAudioParam(-14),
        knee: createFakeAudioParam(12),
        ratio: createFakeAudioParam(6),
        attack: createFakeAudioParam(0.003),
        release: createFakeAudioParam(0.16),
      };
    }

    public createConvolver() {
      stats.convolvers += 1;
      return {
        ...createFakeNode(),
        buffer: null,
      };
    }

    public createStereoPanner() {
      return {
        ...createFakeNode(),
        pan: createFakeAudioParam(0),
      };
    }

    public createOscillator() {
      stats.oscillators += 1;
      return {
        ...createFakeNode(),
        type: 'sine',
        frequency: createFakeAudioParam(440),
        detune: createFakeAudioParam(0),
        onended: null as null | (() => void),
        start: vi.fn(),
        stop: vi.fn(),
      };
    }

    public createBufferSource() {
      stats.noiseSources += 1;
      return {
        ...createFakeNode(),
        buffer: null,
        onended: null as null | (() => void),
        start: vi.fn(),
        stop: vi.fn(),
      };
    }
  }

  vi.stubGlobal('window', {
    AudioContext: FakeAudioContext,
    setInterval: vi.fn(() => 1),
    clearInterval: vi.fn(),
  });

  return stats;
}

describe('Phase 3 Studio Web Audio Engine', () => {
  let stats: ReturnType<typeof installFakeAudioContext>;

  beforeEach(() => {
    stats = installFakeAudioContext();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('builds mastering EQ, DynamicsCompressor, Convolver reverb, and reuses exactly 2 buffers', () => {
    const audio = new ProceduralAudio();
    audio.unlock();

    const diag = audio.getDiagnostics();
    expect(diag.graphInitialized).toBe(true);
    expect(diag.compressorActive).toBe(true);
    expect(diag.convolverActive).toBe(true);
    expect(diag.sharedBufferCount).toBe(2);
    expect(stats.compressors).toBe(1);
    expect(stats.convolvers).toBe(1);
    expect(stats.buffersCreated).toBe(2);

    const filterTypes = stats.filters.map((f) => f.type);
    expect(filterTypes).toContain('lowshelf');
    expect(filterTypes).toContain('highshelf');

    // Calling 20 layered SFX must allocate ZERO new AudioBuffers
    for (let i = 0; i < 20; i++) {
      audio.playUiClick();
      audio.playAdmit((i % 10) + 1);
      audio.playBounceYeet();
      audio.playRuleRip();
    }
    expect(stats.buffersCreated).toBe(2);
    audio.dispose();
    expect(stats.closed).toBe(true);
  });

  it('scales admit combos harmonically along D-minor pentatonic with micro-pitch variation', () => {
    const audio = new ProceduralAudio();
    audio.unlock();

    audio.playAdmit(1);
    const note1 = audio.getDiagnostics().lastNoteHz;
    audio.playAdmit(1);
    const note1Repeat = audio.getDiagnostics().lastNoteHz;
    audio.playAdmit(8);
    const note8 = audio.getDiagnostics().lastNoteHz;

    expect(note1).toBeGreaterThan(PENTATONIC_CLUB_SCALE_HZ[0]! * 0.96);
    expect(note1).toBeLessThan(PENTATONIC_CLUB_SCALE_HZ[0]! * 1.04);
    expect(note1Repeat).not.toBe(note1); // Micro-pitch variation prevents robotic repeats
    expect(note8).toBeGreaterThan(note1 * 2);
    audio.dispose();
  });

  it('triggers multi-layered tone + filtered noise sources for key game events', () => {
    const audio = new ProceduralAudio();
    audio.unlock();
    const oscBefore = stats.oscillators;
    const noiseBefore = stats.noiseSources;

    audio.playVipFanfare();
    audio.playClutchSave(5);
    audio.playFeverUp(3);
    audio.playRecordScratch();
    audio.playShiftClear();

    expect(stats.oscillators - oscBefore).toBeGreaterThan(15);
    expect(stats.noiseSources - noiseBefore).toBeGreaterThanOrEqual(4);
    audio.dispose();
  });

  it('adapts ambient filter/gain to tension and respects music/sfx/background gates', () => {
    const audio = new ProceduralAudio();
    audio.unlock();
    audio.setShiftMusicState(true, 2);
    audio.setAmbientTension(0.95);
    expect(audio.getDiagnostics().ambientTension).toBeCloseTo(0.95, 2);

    // Turning off SFX prevents one-shot noise/tone generation
    const oscBeforeMuted = stats.oscillators;
    audio.setSfxEnabled(false);
    audio.playBounceYeet();
    expect(stats.oscillators).toBe(oscBeforeMuted);

    // Turning off Music disables ambient bed cleanly
    audio.setMusicEnabled(false);
    expect(audio.isMusicEnabled()).toBe(false);

    // Backgrounding suspends AudioContext cleanly
    audio.setSuspendedForBackground(true);
    expect(stats.suspended).toBe(true);
    audio.dispose();
  });
});
