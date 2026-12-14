// src/engine/smoothing.ts
// One Euro filter: smooths jittery landmarks when still, follows quickly when moving.
// Internal to the engine (not part of the shared contract).

import type { Landmark } from '../contracts';

/** Hz. Lower = smoother when still, but more lag. */
const MIN_CUTOFF = 1.5;
/** Higher = less lag during fast movement. Tuned by eye, approximate. */
const BETA = 5;
const DERIVATIVE_CUTOFF = 1.0;
/** If frames are further apart than this (seconds), start fresh. */
const RESET_GAP_SEC = 0.5;

function smoothingFactor(cutoff: number, dt: number): number {
  const r = 2 * Math.PI * cutoff * dt;
  return r / (r + 1);
}

class OneEuroFilter {
  private prevX: number | null = null;
  private prevDx = 0;

  filter(x: number, dt: number): number {
    if (this.prevX === null) {
      this.prevX = x;
      this.prevDx = 0;
      return x;
    }
    const dx = (x - this.prevX) / dt;
    const aD = smoothingFactor(DERIVATIVE_CUTOFF, dt);
    const dxHat = aD * dx + (1 - aD) * this.prevDx;
    const cutoff = MIN_CUTOFF + BETA * Math.abs(dxHat);
    const a = smoothingFactor(cutoff, dt);
    const xHat = a * x + (1 - a) * this.prevX;
    this.prevX = xHat;
    this.prevDx = dxHat;
    return xHat;
  }
}

export class LandmarkSmoother {
  private filters: OneEuroFilter[][] = [];
  private lastT: number | null = null;

  reset(): void {
    this.filters = [];
    this.lastT = null;
  }

  smooth(landmarks: Landmark[], t: number): Landmark[] {
    if (this.lastT !== null && (t <= this.lastT || t - this.lastT > RESET_GAP_SEC)) {
      this.reset();
    }
    const dt = this.lastT === null ? 1 / 30 : t - this.lastT;
    this.lastT = t;

    return landmarks.map((lm, i) => {
      let f = this.filters[i];
      if (!f) {
        f = [new OneEuroFilter(), new OneEuroFilter(), new OneEuroFilter()];
        this.filters[i] = f;
      }
      return {
        x: f[0].filter(lm.x, dt),
        y: f[1].filter(lm.y, dt),
        z: f[2].filter(lm.z, dt),
        visibility: lm.visibility,
      };
    });
  }
}
