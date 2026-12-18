import { BALANCE } from '../../config/balance.config';
import type { SwipeDirection } from '../types';

export interface SwipeClassification {
  readonly direction: SwipeDirection | null;
  readonly committed: boolean;
  readonly ratio: number;
  readonly tiltRad: number;
  readonly distance: number;
}

/**
 * Classifies a 2D drag vector (dx, dy) into LEFT / RIGHT / UP or null (deadzone).
 * Prevents diagonal swipe mistakes by enforcing explicit angular zones + deadzone.
 */
export function classifySwipeVector(dx: number, dy: number): SwipeClassification {
  const distance = Math.hypot(dx, dy);
  if (distance < BALANCE.swipe.deadzonePx) {
    return {
      direction: null,
      committed: false,
      ratio: 0,
      tiltRad: 0,
      distance,
    };
  }

  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  let direction: SwipeDirection;

  if (angleDeg >= BALANCE.swipe.upMinDeg && angleDeg <= BALANCE.swipe.upMaxDeg) {
    direction = 'UP';
  } else if (dx >= 0) {
    direction = 'RIGHT';
  } else {
    direction = 'LEFT';
  }

  const commitSpan = Math.max(1, BALANCE.swipe.commitDistancePx);
  const ratio = Math.min(1, distance / commitSpan);
  const committed = distance >= commitSpan;
  const tiltRad =
    direction === 'LEFT'
      ? -0.22 * ratio
      : direction === 'RIGHT'
        ? 0.22 * ratio
        : 0;

  return {
    direction,
    committed,
    ratio,
    tiltRad,
    distance,
  };
}
