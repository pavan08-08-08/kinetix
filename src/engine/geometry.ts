// src/engine/geometry.ts
// Pose geometry helpers. All inputs are MediaPipe landmark indices (0..32).
// Landmarks are normalised 0..1, so we convert to pixels with frame.width/height
// before measuring, otherwise angles are distorted on non-square frames.
// If a landmark is missing, functions return NaN (callers should check visible() first).

import type { PoseFrame } from '../contracts';

/** Minimum MediaPipe visibility score for a landmark to count as visible. */
const MIN_VISIBILITY = 0.5;

interface Point { x: number; y: number }

function toPixels(frame: PoseFrame, index: number): Point | null {
  const lm = frame.landmarks[index];
  if (!lm) return null;
  return { x: lm.x * frame.width, y: lm.y * frame.height };
}

/** Angle in degrees at joint b, formed by a-b-c. Range 0..180. */
export function angle(a: number, b: number, c: number, frame: PoseFrame): number {
  const A = toPixels(frame, a);
  const B = toPixels(frame, b);
  const C = toPixels(frame, c);
  if (!A || !B || !C) return NaN;

  const v1x = A.x - B.x;
  const v1y = A.y - B.y;
  const v2x = C.x - B.x;
  const v2y = C.y - B.y;
  const m1 = Math.hypot(v1x, v1y);
  const m2 = Math.hypot(v2x, v2y);
  if (m1 === 0 || m2 === 0) return NaN;

  let cos = (v1x * v2x + v1y * v2y) / (m1 * m2);
  cos = Math.max(-1, Math.min(1, cos));
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Inclination in degrees of the segment bottom->top, measured from vertical.
 * 0 = top is straight above bottom (upright), 90 = horizontal, >90 = top below bottom.
 * Image y grows downward, which is handled here.
 */
export function inclination(bottom: number, top: number, frame: PoseFrame): number {
  const B = toPixels(frame, bottom);
  const T = toPixels(frame, top);
  if (!B || !T) return NaN;

  const dx = T.x - B.x;
  const up = B.y - T.y; // positive when top is above bottom on screen
  if (dx === 0 && up === 0) return NaN;
  return (Math.atan2(Math.abs(dx), up) * 180) / Math.PI;
}

/** Distance in pixels between landmarks a and b. */
export function distance(a: number, b: number, frame: PoseFrame): number {
  const A = toPixels(frame, a);
  const B = toPixels(frame, b);
  if (!A || !B) return NaN;
  return Math.hypot(A.x - B.x, A.y - B.y);
}

/** True only if every listed landmark exists and has visibility >= MIN_VISIBILITY. */
export function visible(frame: PoseFrame, indices: number[]): boolean {
  for (const i of indices) {
    const lm = frame.landmarks[i];
    if (!lm || !(lm.visibility >= MIN_VISIBILITY)) return false;
  }
  return true;
}