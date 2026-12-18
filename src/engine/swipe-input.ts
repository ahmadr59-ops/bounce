import { BALANCE } from '../config/balance.config';
import { classifySwipeVector } from '../core/math/swipe-classifier';
import type { SwipeDirection } from '../core/types';

export interface DragPreviewState {
  readonly active: boolean;
  readonly dx: number;
  readonly dy: number;
  readonly vx: number;
  readonly vy: number;
  readonly direction: SwipeDirection | null;
  readonly committed: boolean;
  readonly ratio: number;
  readonly tiltRad: number;
}

export interface SwipeInputCallbacks {
  readonly onTapCanvas: () => void;
  readonly onSwipeCommit: (direction: SwipeDirection) => void;
  readonly onPointerCancel: () => void;
  readonly onShortcutRetry: () => void;
  readonly onShortcutPauseToggle: () => void;
  readonly onShortcutMuteToggle: () => void;
  readonly onCommitThresholdCrossed?: (direction: SwipeDirection) => void;
  readonly onDragReleaseCancel?: (lastDx: number, lastDy: number) => void;
}

const EMPTY_PREVIEW: DragPreviewState = {
  active: false,
  dx: 0,
  dy: 0,
  vx: 0,
  vy: 0,
  direction: null,
  committed: false,
  ratio: 0,
  tiltRad: 0,
};

export class SwipeInputController {
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: SwipeInputCallbacks;
  private scale = 1;
  private activePointerId: number | null = null;
  private startClientX = 0;
  private startClientY = 0;
  private lastDx = 0;
  private lastDy = 0;
  private lastMoveTimeMs = 0;
  private smoothVx = 0;
  private smoothVy = 0;
  private wasCommitted = false;
  private lastCommittedDir: SwipeDirection | null = null;
  private preview: DragPreviewState = EMPTY_PREVIEW;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, callbacks: SwipeInputCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerCancel);
    this.canvas.addEventListener('lostpointercapture', this.handlePointerCancel);
    window.addEventListener('keydown', this.handleKeyDown);
  }

  public setScale(scale: number): void {
    this.scale = Math.max(0.1, scale);
  }

  public getDragPreview(): DragPreviewState {
    return this.preview;
  }

  public resetActivePointer(): void {
    this.activePointerId = null;
    this.wasCommitted = false;
    this.lastCommittedDir = null;
    this.smoothVx = 0;
    this.smoothVy = 0;
    this.preview = EMPTY_PREVIEW;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerCancel);
    this.canvas.removeEventListener('lostpointercapture', this.handlePointerCancel);
    window.removeEventListener('keydown', this.handleKeyDown);
  }

  private readonly handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (this.activePointerId !== null) return;

    e.preventDefault();
    this.activePointerId = e.pointerId;
    this.startClientX = e.clientX;
    this.startClientY = e.clientY;
    this.lastDx = 0;
    this.lastDy = 0;
    this.smoothVx = 0;
    this.smoothVy = 0;
    this.lastMoveTimeMs = e.timeStamp || performance.now();
    this.wasCommitted = false;
    this.lastCommittedDir = null;
    this.preview = { ...EMPTY_PREVIEW, active: true };

    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without capture support
    }
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    e.preventDefault();

    const dx = (e.clientX - this.startClientX) / this.scale;
    const dy = (e.clientY - this.startClientY) / this.scale;
    const nowMs = e.timeStamp || performance.now();
    const dtSec = Math.max(0.004, (nowMs - this.lastMoveTimeMs) / 1000);
    const instVx = (dx - this.lastDx) / dtSec;
    const instVy = (dy - this.lastDy) / dtSec;
    this.smoothVx = this.smoothVx * 0.55 + Math.max(-1800, Math.min(1800, instVx)) * 0.45;
    this.smoothVy = this.smoothVy * 0.55 + Math.max(-1800, Math.min(1800, instVy)) * 0.45;
    this.lastDx = dx;
    this.lastDy = dy;
    this.lastMoveTimeMs = nowMs;

    const classified = classifySwipeVector(dx, dy);

    if (
      classified.committed &&
      classified.direction !== null &&
      (!this.wasCommitted || this.lastCommittedDir !== classified.direction)
    ) {
      this.wasCommitted = true;
      this.lastCommittedDir = classified.direction;
      this.callbacks.onCommitThresholdCrossed?.(classified.direction);
    } else if (!classified.committed) {
      this.wasCommitted = false;
      this.lastCommittedDir = null;
    }

    const maxPx = BALANCE.swipe.maxPreviewPx;
    const clampedDist = Math.min(maxPx, classified.distance);
    const factor = classified.distance > 0 ? clampedDist / classified.distance : 0;

    this.preview = {
      active: true,
      dx: dx * factor,
      dy: dy * factor,
      vx: this.smoothVx,
      vy: this.smoothVy,
      direction: classified.direction,
      committed: classified.committed,
      ratio: classified.ratio,
      tiltRad: classified.tiltRad,
    };
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    e.preventDefault();
    this.releaseCapture(e.pointerId);

    const dx = (e.clientX - this.startClientX) / this.scale;
    const dy = (e.clientY - this.startClientY) / this.scale;
    const classified = classifySwipeVector(dx, dy);

    this.resetActivePointer();

    if (classified.distance < 14) {
      this.callbacks.onTapCanvas();
      return;
    }

    if (classified.committed && classified.direction !== null) {
      this.callbacks.onSwipeCommit(classified.direction);
    } else {
      this.callbacks.onDragReleaseCancel?.(dx, dy);
    }
  };

  private readonly handlePointerCancel = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    this.releaseCapture(e.pointerId);
    this.resetActivePointer();
    this.callbacks.onPointerCancel();
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
      e.preventDefault();
      this.callbacks.onSwipeCommit('LEFT');
    } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
      e.preventDefault();
      this.callbacks.onSwipeCommit('RIGHT');
    } else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
      e.preventDefault();
      this.callbacks.onSwipeCommit('UP');
    } else if (e.key.toLowerCase() === 'r') {
      this.callbacks.onShortcutRetry();
    } else if (e.key === 'Escape' || e.key === ' ') {
      e.preventDefault();
      this.callbacks.onShortcutPauseToggle();
    } else if (e.key.toLowerCase() === 'm') {
      this.callbacks.onShortcutMuteToggle();
    }
  };

  private releaseCapture(pointerId: number): void {
    try {
      if (this.canvas.hasPointerCapture(pointerId)) {
        this.canvas.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore
    }
  }
}
