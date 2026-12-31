/**
 * @file src/components/ui/SwipeableRow.tsx
 * @description Tactile swipe-right-to-reply wrapper for chat and DM message rows.
 * Slides the row smoothly on horizontal drag, reveals a reply icon affordance behind it,
 * triggers subtle haptic feedback when armed, and resets gracefully with compositor-only transform.
 */

import React, { useRef, useState } from 'react';
import { Reply } from 'lucide-react';
import { evaluateHorizontalSwipe, resolveSwipeAxis, rubberBandClamp, type SwipeAxis } from '../../shared/gestures';
import { triggerHaptic } from '../../hooks/useSwipeGesture';

interface SwipeableRowProps {
  onSwipeRight?: () => void;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}

const TRIGGER_PX = 56;
const MAX_DRAG_PX = 76;

export const SwipeableRow: React.FC<SwipeableRowProps> = ({
  onSwipeRight,
  disabled = false,
  className = '',
  children,
}) => {
  const startRef = useRef<{ x: number; y: number; t: number; axis: SwipeAxis; armed: boolean } | null>(null);
  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (disabled || !onSwipeRight || e.touches.length !== 1) return;
    const target = e.target;
    if (target instanceof Element && target.closest('input, textarea, select, [data-no-swipe="true"]')) {
      return;
    }
    const touch = e.touches[0];
    startRef.current = { x: touch.clientX, y: touch.clientY, t: Date.now(), axis: 'none', armed: false };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const start = startRef.current;
    if (!start || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    if (start.axis === 'none') {
      start.axis = resolveSwipeAxis(dx, dy, 12);
    }
    if (start.axis !== 'horizontal' || dx <= 0) {
      if (offsetX !== 0) setOffsetX(0);
      return;
    }
    setIsDragging(true);
    const nextOffset = rubberBandClamp(dx, MAX_DRAG_PX, 0.2);
    if (nextOffset >= TRIGGER_PX && !start.armed) {
      start.armed = true;
      triggerHaptic(12);
    }
    setOffsetX(nextOffset);
  };

  const finish = (clientX: number | null) => {
    const start = startRef.current;
    startRef.current = null;
    setIsDragging(false);
    setOffsetX(0);
    if (!start || clientX === null || start.axis !== 'horizontal' || !onSwipeRight) return;
    const dx = clientX - start.x;
    const dir = evaluateHorizontalSwipe(dx, Date.now() - start.t, {
      minDistance: TRIGGER_PX,
      minFlickDistance: 40,
      minVelocity: 0.45,
    });
    if (dir === 'right') {
      onSwipeRight();
    }
  };

  const revealOpacity = Math.min(1, offsetX / 44);
  const revealScale = 0.72 + Math.min(1, offsetX / TRIGGER_PX) * 0.34;
  const isArmed = offsetX >= TRIGGER_PX;

  return (
    <div
      className={`relative ${className}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={(e) => finish(e.changedTouches[0]?.clientX ?? null)}
      onTouchCancel={() => {
        startRef.current = null;
        setIsDragging(false);
        setOffsetX(0);
      }}
    >
      {offsetX > 4 && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute left-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border transition-colors ${
            isArmed
              ? 'border-[var(--hp-accent)] bg-[var(--hp-accent)] text-[var(--hp-accent-text)] shadow-md'
              : 'border-[var(--hp-border-strong)] bg-[var(--hp-surface-elevated)] text-[var(--hp-muted)]'
          }`}
          style={{
            opacity: revealOpacity,
            transform: `translateY(-50%) scale(${revealScale})`,
          }}
        >
          <Reply className="h-3.5 w-3.5" />
        </div>
      )}
      <div
        style={{
          transform: offsetX > 0 ? `translate3d(${offsetX}px, 0, 0)` : undefined,
          transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {children}
      </div>
    </div>
  );
};
