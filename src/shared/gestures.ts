/**
 * @file src/shared/gestures.ts
 * @description Pure, framework-free touch & pointer gesture math helpers for HopPic.
 * Handles axis locking (so vertical scrolling is never hijacked), swipe thresholds,
 * edge detection, rubber-band drag clamping, pull-to-refresh progress, and double-tap timing.
 */

export type SwipeAxis = 'none' | 'horizontal' | 'vertical';
export type SwipeDirection = 'left' | 'right' | 'up' | 'down' | 'none';

export interface SwipeThresholds {
  /** Minimum movement in px before locking onto an axis. */
  lockDistance?: number;
  /** Minimum horizontal/vertical travel in px to commit a swipe. */
  minDistance?: number;
  /** Minimum velocity in px/ms to commit a short flick swipe. */
  minVelocity?: number;
  /** Minimum travel required even for a fast flick swipe. */
  minFlickDistance?: number;
}

const DEFAULT_LOCK_DISTANCE = 10;
const DEFAULT_MIN_DISTANCE = 64;
const DEFAULT_MIN_VELOCITY = 0.42;
const DEFAULT_MIN_FLICK_DISTANCE = 32;

/**
 * Determines whether a pointer drag is predominantly horizontal or vertical.
 * Returns 'none' until the pointer travels beyond `lockDistance`.
 */
export function resolveSwipeAxis(
  dx: number,
  dy: number,
  lockDistance: number = DEFAULT_LOCK_DISTANCE,
): SwipeAxis {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < lockDistance && absY < lockDistance) {
    return 'none';
  }
  // Bias slightly toward vertical scroll so natural reading swipes stay smooth.
  if (absY * 1.15 >= absX) {
    return 'vertical';
  }
  return 'horizontal';
}

/**
 * Evaluates a completed horizontal swipe based on distance and flick velocity.
 */
export function evaluateHorizontalSwipe(
  dx: number,
  durationMs: number,
  thresholds: SwipeThresholds = {},
): 'left' | 'right' | 'none' {
  const minDistance = thresholds.minDistance ?? DEFAULT_MIN_DISTANCE;
  const minVelocity = thresholds.minVelocity ?? DEFAULT_MIN_VELOCITY;
  const minFlickDistance = thresholds.minFlickDistance ?? DEFAULT_MIN_FLICK_DISTANCE;

  const absX = Math.abs(dx);
  const safeDuration = Math.max(durationMs, 1);
  const velocity = absX / safeDuration;

  const qualifiesDistance = absX >= minDistance;
  const qualifiesFlick = absX >= minFlickDistance && velocity >= minVelocity;

  if (!qualifiesDistance && !qualifiesFlick) {
    return 'none';
  }
  return dx > 0 ? 'right' : 'left';
}

/**
 * Evaluates a completed vertical pull/swipe based on distance and flick velocity.
 */
export function evaluateVerticalSwipe(
  dy: number,
  durationMs: number,
  thresholds: SwipeThresholds = {},
): 'up' | 'down' | 'none' {
  const minDistance = thresholds.minDistance ?? DEFAULT_MIN_DISTANCE;
  const minVelocity = thresholds.minVelocity ?? DEFAULT_MIN_VELOCITY;
  const minFlickDistance = thresholds.minFlickDistance ?? DEFAULT_MIN_FLICK_DISTANCE;

  const absY = Math.abs(dy);
  const safeDuration = Math.max(durationMs, 1);
  const velocity = absY / safeDuration;

  const qualifiesDistance = absY >= minDistance;
  const qualifiesFlick = absY >= minFlickDistance && velocity >= minVelocity;

  if (!qualifiesDistance && !qualifiesFlick) {
    return 'none';
  }
  return dy > 0 ? 'down' : 'up';
}

/**
 * Applies soft rubber-band resistance beyond a drag limit so swipeable elements feel physical.
 */
export function rubberBandClamp(value: number, max: number, resistance = 0.25): number {
  if (max <= 0) return 0;
  if (value <= 0) return 0;
  if (value <= max) return value;
  const extra = value - max;
  return max + extra * resistance;
}

/**
 * Checks whether a touch began inside the left screen edge zone for opening a left drawer.
 */
export function isLeftEdgeTouch(clientX: number, edgeWidthPx = 40): boolean {
  return clientX >= 0 && clientX <= edgeWidthPx;
}

/**
 * Checks whether a touch began inside the right screen edge zone for opening a right drawer.
 */
export function isRightEdgeTouch(clientX: number, viewportWidth: number, edgeWidthPx = 40): boolean {
  return viewportWidth > 0 && clientX >= viewportWidth - edgeWidthPx && clientX <= viewportWidth;
}

/**
 * Computes normalized pull-to-refresh progress (0..1) and whether the threshold is armed.
 */
export function computePullProgress(
  pullDistancePx: number,
  triggerDistancePx = 72,
): { offsetPx: number; progress: number; ready: boolean } {
  const clamped = Math.max(0, pullDistancePx);
  const offsetPx = rubberBandClamp(clamped, triggerDistancePx * 1.15, 0.22);
  const progress = Math.min(1, clamped / Math.max(triggerDistancePx, 1));
  return {
    offsetPx,
    progress,
    ready: clamped >= triggerDistancePx,
  };
}

/**
 * Detects a double-tap gesture given previous and current tap timestamps.
 */
export function shouldTriggerDoubleTap(
  lastTapMs: number,
  nowMs: number,
  maxIntervalMs = 300,
): boolean {
  if (lastTapMs <= 0) return false;
  const delta = nowMs - lastTapMs;
  return delta > 0 && delta <= maxIntervalMs;
}
