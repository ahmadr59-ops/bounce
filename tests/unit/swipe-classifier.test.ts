import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/config/balance.config';
import { classifySwipeVector } from '../../src/core/math/swipe-classifier';

describe('Swipe Vector Classifier', () => {
  it('stays neutral below deadzone and before commit distance', () => {
    const insideDeadzone = classifySwipeVector(10, -10);
    expect(insideDeadzone.direction).toBeNull();
    expect(insideDeadzone.committed).toBe(false);
    expect(insideDeadzone.ratio).toBe(0);

    const previewOnly = classifySwipeVector(BALANCE.swipe.deadzonePx + 8, 0);
    expect(previewOnly.direction).toBe('RIGHT');
    expect(previewOnly.committed).toBe(false);
    expect(previewOnly.ratio).toBeGreaterThan(0);
    expect(previewOnly.ratio).toBeLessThan(1);
  });

  it('commits LEFT, RIGHT, and UP strictly past commitDistancePx', () => {
    const right = classifySwipeVector(BALANCE.swipe.commitDistancePx, 10);
    expect(right.direction).toBe('RIGHT');
    expect(right.committed).toBe(true);

    const left = classifySwipeVector(-BALANCE.swipe.commitDistancePx, -5);
    expect(left.direction).toBe('LEFT');
    expect(left.committed).toBe(true);

    const up = classifySwipeVector(0, -BALANCE.swipe.commitDistancePx);
    expect(up.direction).toBe('UP');
    expect(up.committed).toBe(true);
  });

  it('respects UP cone (-135deg to -45deg) vs LEFT/RIGHT boundaries', () => {
    // At 44 deg above +X (-44 deg), should classify RIGHT
    const diagRight = classifySwipeVector(70, -65);
    expect(diagRight.direction).toBe('RIGHT');

    // Pure upward (-90 deg) and -60 deg classify UP
    const upperRightCone = classifySwipeVector(40, -70);
    expect(upperRightCone.direction).toBe('UP');

    // At -140 deg, should classify LEFT
    const diagLeft = classifySwipeVector(-70, -58);
    expect(diagLeft.direction).toBe('LEFT');

    // Downward drags classify by horizontal sign (never UP)
    const downRight = classifySwipeVector(70, 50);
    expect(downRight.direction).toBe('RIGHT');
  });
});
