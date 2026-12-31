/**
 * @file src/hooks/useSwipeGesture.ts
 * @description Reusable React hook & lightweight haptic feedback helper for mobile-first
 * touch swipe interactions, edge-to-open drawers, swipe-to-reply rows, and pull-to-refresh.
 * Respects interactive form elements so inputs, sliders, and buttons are never hijacked.
 */

import { useRef, useState } from 'react';
import {
  computePullProgress,
  evaluateHorizontalSwipe,
  resolveSwipeAxis,
  rubberBandClamp,
  shouldTriggerDoubleTap,
  type SwipeAxis,
  type SwipeThresholds,
} from '../shared/gestures';

export function triggerHaptic(pattern: number | number[] = 12): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore on browsers that block or omit Vibration API
  }
}

function shouldIgnoreGestureTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest('input, textarea, select, [contenteditable="true"], [data-no-swipe="true"]'),
  );
}

export interface HorizontalSwipeHandlersOptions extends SwipeThresholds {
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  /** Optional filter evaluated at touchstart (e.g. only allow edge touches). */
  canStart?: (startX: number, startY: number) => boolean;
  /** Optional max live drag offset returned in `dragX` for tactile visual feedback. */
  maxDragPx?: number;
  disabled?: boolean;
}

export function useHorizontalSwipe(options: HorizontalSwipeHandlersOptions) {
  const startRef = useRef<{ x: number; y: number; t: number; axis: SwipeAxis } | null>(null);
  const [dragX, setDragX] = useState(0);

  const onTouchStart = (e: React.TouchEvent) => {
    if (options.disabled || e.touches.length !== 1 || shouldIgnoreGestureTarget(e.target)) {
      startRef.current = null;
      return;
    }
    const touch = e.touches[0];
    if (options.canStart && !options.canStart(touch.clientX, touch.clientY)) {
      startRef.current = null;
      return;
    }
    startRef.current = { x: touch.clientX, y: touch.clientY, t: Date.now(), axis: 'none' };
  };

  const onTouchMove = (e: React.TouchEvent) => {
    const start = startRef.current;
    if (!start || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    if (start.axis === 'none') {
      start.axis = resolveSwipeAxis(dx, dy, options.lockDistance);
    }
    if (start.axis !== 'horizontal') return;

    if (options.maxDragPx && options.maxDragPx > 0) {
      const sign = dx >= 0 ? 1 : -1;
      // Only show rubber-band feedback when the corresponding direction handler exists
      if ((dx > 0 && options.onSwipeRight) || (dx < 0 && options.onSwipeLeft)) {
        setDragX(sign * rubberBandClamp(Math.abs(dx), options.maxDragPx, 0.2));
      }
    }
  };

  const finish = (clientX: number | null) => {
    const start = startRef.current;
    startRef.current = null;
    setDragX(0);
    if (!start || clientX === null || start.axis !== 'horizontal') return;
    const dx = clientX - start.x;
    const dir = evaluateHorizontalSwipe(dx, Date.now() - start.t, options);
    if (dir === 'left' && options.onSwipeLeft) {
      triggerHaptic(10);
      options.onSwipeLeft();
    } else if (dir === 'right' && options.onSwipeRight) {
      triggerHaptic(10);
      options.onSwipeRight();
    }
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    const touch = e.changedTouches[0];
    finish(touch ? touch.clientX : null);
  };

  const onTouchCancel = () => {
    startRef.current = null;
    setDragX(0);
  };

  return {
    dragX,
    isDragging: dragX !== 0,
    handlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel,
    },
  };
}

export interface PullToRefreshOptions {
  scrollRef: React.RefObject<HTMLElement | null>;
  onRefresh: () => void | Promise<void>;
  triggerDistancePx?: number;
  disabled?: boolean;
}

export function usePullToRefresh({
  scrollRef,
  onRefresh,
  triggerDistancePx = 72,
  disabled = false,
}: PullToRefreshOptions) {
  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const armedRef = useRef(false);
  const [pullOffset, setPullOffset] = useState(0);
  const [pullProgress, setPullProgress] = useState(0);
  const [pullReady, setPullReady] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const onTouchStart = (e: React.TouchEvent) => {
    if (disabled || refreshing || e.touches.length !== 1 || shouldIgnoreGestureTarget(e.target)) {
      startYRef.current = null;
      return;
    }
    const scroller = scrollRef.current;
    if (scroller && scroller.scrollTop > 4) {
      startYRef.current = null;
      return;
    }
    startYRef.current = e.touches[0].clientY;
    startXRef.current = e.touches[0].clientX;
    armedRef.current = false;
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (startYRef.current === null || startXRef.current === null || refreshing) return;
    const scroller = scrollRef.current;
    if (scroller && scroller.scrollTop > 4) {
      startYRef.current = null;
      setPullOffset(0);
      setPullProgress(0);
      setPullReady(false);
      return;
    }
    const dy = e.touches[0].clientY - startYRef.current;
    const dx = e.touches[0].clientX - startXRef.current;
    if (dy <= 0 || Math.abs(dx) > dy * 0.9) {
      setPullOffset(0);
      setPullProgress(0);
      setPullReady(false);
      return;
    }
    const next = computePullProgress(dy, triggerDistancePx);
    if (next.ready && !armedRef.current) {
      armedRef.current = true;
      triggerHaptic(14);
    }
    setPullOffset(next.offsetPx);
    setPullProgress(next.progress);
    setPullReady(next.ready);
  };

  const reset = () => {
    startYRef.current = null;
    startXRef.current = null;
    armedRef.current = false;
    setPullOffset(0);
    setPullProgress(0);
    setPullReady(false);
  };

  const onTouchEnd = async () => {
    const shouldRefresh = armedRef.current && !refreshing;
    reset();
    if (shouldRefresh) {
      setRefreshing(true);
      try {
        await onRefresh();
      } finally {
        setRefreshing(false);
      }
    }
  };

  return {
    pullOffset,
    pullProgress,
    pullReady,
    refreshing,
    handlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: reset,
    },
  };
}

export function useDoubleTap(onDoubleTap: () => void, maxIntervalMs = 300) {
  const lastTapRef = useRef<number>(0);
  return () => {
    const now = Date.now();
    if (shouldTriggerDoubleTap(lastTapRef.current, now, maxIntervalMs)) {
      lastTapRef.current = 0;
      triggerHaptic(14);
      onDoubleTap();
    } else {
      lastTapRef.current = now;
    }
  };
}
