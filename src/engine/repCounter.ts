// src/engine/repCounter.ts
// Counts repetitions from one value over time (e.g. knee angle).
// A rep = value goes from "up" (>= upAbove) down below downBelow, then back above upAbove.
// The gap between the two thresholds (hysteresis) stops jitter from counting extra reps.

export interface RepCompletion { startT: number; endT: number }
export interface RepUpdate { count: number; completed: RepCompletion | null }

export class RepCounter {
  private readonly downBelow: number;
  private readonly upAbove: number;
  private state: 'up' | 'down' = 'up';
  private count = 0;
  /** Last time the value was in the "up" zone; used as the rep start time. */
  private lastUpT: number | null = null;

  constructor(downBelow: number, upAbove: number) {
    if (!(downBelow < upAbove)) {
      throw new Error(`RepCounter: downBelow (${downBelow}) must be less than upAbove (${upAbove})`);
    }
    this.downBelow = downBelow;
    this.upAbove = upAbove;
  }

  update(value: number, t: number): RepUpdate {
    // Ignore missing measurements instead of breaking the count.
    if (!Number.isFinite(value)) return { count: this.count, completed: null };

    if (this.lastUpT === null) this.lastUpT = t;

    if (this.state === 'up') {
      if (value >= this.upAbove) this.lastUpT = t;
      if (value < this.downBelow) this.state = 'down';
      return { count: this.count, completed: null };
    }

    // state === 'down'
    if (value > this.upAbove) {
      this.count += 1;
      this.state = 'up';
      const completed: RepCompletion = { startT: this.lastUpT, endT: t };
      this.lastUpT = t;
      return { count: this.count, completed };
    }
    return { count: this.count, completed: null };
  }
}