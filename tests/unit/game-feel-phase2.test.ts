import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/config/balance.config';
import { FeedbackController } from '../../src/engine/feedback';
import { ParticlePool } from '../../src/engine/particles';

describe('Phase 2 Game Feel: FeedbackController & Zero-GC ParticlePool', () => {
  it('converges spring camera lead, zoom, and card spawn scale smoothly', () => {
    const fb = new FeedbackController();
    fb.setCameraTargets(18, -10, 1.03);
    fb.triggerCardSpawn();

    let state = fb.update(0.016);
    expect(state.cardScale).toBeLessThan(1.0);
    expect(state.leadX).toBeGreaterThan(0);
    expect(state.zoom).toBeGreaterThan(1.0);

    for (let i = 0; i < 40; i++) {
      state = fb.update(0.016);
    }
    expect(state.cardScale).toBeCloseTo(1.0, 2);
    expect(state.leadX).toBeCloseTo(18, 0);
    expect(state.zoom).toBeCloseTo(1.03, 2);
  });

  it('activates hitstop for exact clamped duration and expires cleanly', () => {
    const fb = new FeedbackController();
    fb.triggerHitstop(30);
    expect(fb.isHitstopped()).toBe(true);

    fb.update(0.015);
    expect(fb.isHitstopped()).toBe(true);

    fb.update(0.02);
    expect(fb.isHitstopped()).toBe(false);
  });

  it('respects reducedMotion by suppressing hitstop, shake, lead, and zoom', () => {
    const fb = new FeedbackController();
    fb.setReducedMotion(true);
    fb.triggerHitstop(40);
    fb.addDirectionalShake(1, 0, 1);
    fb.setCameraTargets(20, 20, 1.05);
    fb.triggerFlash('#ff3b6b', 0.4);

    const state = fb.update(0.016);
    expect(fb.isHitstopped()).toBe(false);
    expect(state.shakeX).toBe(0);
    expect(state.shakeY).toBe(0);
    expect(state.leadX).toBe(0);
    expect(state.zoom).toBe(1);
    expect(state.flashAlpha).toBeLessThanOrEqual(0.08);
  });

  it('enforces pre-allocated ParticlePool & ShockwaveRing ring-buffer limits without leaks', () => {
    const pool = new ParticlePool();

    for (let i = 0; i < 30; i++) {
      pool.spawnVipConfetti(200, 310);
      pool.spawnAdmitBurst(290, 440, '#14f1d9');
      pool.spawnClutchBurst(200, 455, '#ffd166');
    }

    const counts = pool.getActiveCounts();
    expect(counts.particles).toBeLessThanOrEqual(BALANCE.renderer.maxParticles);
    expect(counts.shockwaves).toBeLessThanOrEqual(BALANCE.renderer.maxShockwaves);
    expect(counts.particles).toBeGreaterThan(0);
    expect(counts.shockwaves).toBeGreaterThan(0);

    for (let i = 0; i < 80; i++) {
      pool.update(0.02);
    }
    const drained = pool.getActiveCounts();
    expect(drained.particles).toBe(0);
    expect(drained.shockwaves).toBe(0);
  });
});
