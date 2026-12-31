import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePullProgress,
  evaluateHorizontalSwipe,
  evaluateVerticalSwipe,
  isLeftEdgeTouch,
  isRightEdgeTouch,
  resolveSwipeAxis,
  rubberBandClamp,
  shouldTriggerDoubleTap,
} from './gestures';

test('resolveSwipeAxis waits until lockDistance is exceeded', () => {
  assert.equal(resolveSwipeAxis(3, 4), 'none');
  assert.equal(resolveSwipeAxis(9, -8), 'none');
});

test('resolveSwipeAxis favors vertical scroll slightly over diagonal movement', () => {
  assert.equal(resolveSwipeAxis(20, 20), 'vertical');
  assert.equal(resolveSwipeAxis(30, 10), 'horizontal');
  assert.equal(resolveSwipeAxis(-40, 12), 'horizontal');
  assert.equal(resolveSwipeAxis(12, -35), 'vertical');
});

test('evaluateHorizontalSwipe commits on distance or fast flick', () => {
  assert.equal(evaluateHorizontalSwipe(80, 500), 'right');
  assert.equal(evaluateHorizontalSwipe(-90, 600), 'left');
  assert.equal(evaluateHorizontalSwipe(25, 400), 'none');
  // Fast flick over 40px in 60ms (~0.66 px/ms)
  assert.equal(evaluateHorizontalSwipe(40, 60), 'right');
  assert.equal(evaluateHorizontalSwipe(-42, 70), 'left');
  // Too short even if fast
  assert.equal(evaluateHorizontalSwipe(20, 20), 'none');
});

test('evaluateVerticalSwipe commits on distance or fast flick', () => {
  assert.equal(evaluateVerticalSwipe(84, 500), 'down');
  assert.equal(evaluateVerticalSwipe(-84, 500), 'up');
  assert.equal(evaluateVerticalSwipe(42, 65), 'down');
  assert.equal(evaluateVerticalSwipe(20, 300), 'none');
});

test('rubberBandClamp resists beyond max without exceeding bounds unexpectedly', () => {
  assert.equal(rubberBandClamp(-10, 80), 0);
  assert.equal(rubberBandClamp(40, 80), 40);
  assert.equal(rubberBandClamp(120, 80, 0.25), 90);
});

test('edge touch helpers detect left and right screen zones', () => {
  assert.equal(isLeftEdgeTouch(12, 36), true);
  assert.equal(isLeftEdgeTouch(80, 36), false);
  assert.equal(isRightEdgeTouch(375, 390, 36), true);
  assert.equal(isRightEdgeTouch(200, 390, 36), false);
});

test('computePullProgress returns normalized progress and armed state', () => {
  const half = computePullProgress(36, 72);
  assert.equal(half.ready, false);
  assert.equal(half.progress, 0.5);
  const full = computePullProgress(80, 72);
  assert.equal(full.ready, true);
  assert.equal(full.progress, 1);
  assert.ok(full.offsetPx >= 72);
});

test('shouldTriggerDoubleTap checks valid timing window', () => {
  assert.equal(shouldTriggerDoubleTap(0, 100), false);
  assert.equal(shouldTriggerDoubleTap(1000, 1220), true);
  assert.equal(shouldTriggerDoubleTap(1000, 1500), false);
  assert.equal(shouldTriggerDoubleTap(1000, 1000), false);
});
