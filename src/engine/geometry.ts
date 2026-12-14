import type { PoseFrame } from '../contracts';

// Starting version. Owner: Member 1.
const px = (f: PoseFrame, i: number) => ({ x: f.landmarks[i].x * f.width, y: f.landmarks[i].y * f.height });

/** Degrees at point b. */
export function angle(a: number, b: number, c: number, frame: PoseFrame): number {
  const p = px(frame, a), q = px(frame, b), r = px(frame, c);
  const d = Math.abs(Math.atan2(p.y - q.y, p.x - q.x) - Math.atan2(r.y - q.y, r.x - q.x)) * (180 / Math.PI);
  return d > 180 ? 360 - d : d;
}
/** Degrees from vertical of the line bottom -> top. */
export function inclination(bottom: number, top: number, frame: PoseFrame): number {
  const b = px(frame, bottom), t = px(frame, top);
  return Math.abs(Math.atan2(t.x - b.x, b.y - t.y)) * (180 / Math.PI);
}
export function distance(a: number, b: number, frame: PoseFrame): number {
  const p = px(frame, a), q = px(frame, b);
  return Math.hypot(p.x - q.x, p.y - q.y);
}
export function visible(frame: PoseFrame, indices: number[]): boolean {
  return indices.every((i) => (frame.landmarks[i]?.visibility ?? 0) >= 0.5);
}
