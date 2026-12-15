// Shared rule-based analyzer for rep exercises (bicep curl, push-up, shoulder press, lunge).
// Owner: Member 4. Each exercise only supplies a config: how to read the pose, how to count reps,
// and which form checks to run. No trained model: every check is a named threshold.
import type {
  Analyzer, AnalysisResult, Finding, LiveState, Metrics, ModuleId, PoseFrame, RepSummary, Severity,
} from '../../contracts';
import { visible } from '../../engine/geometry';
import { RepCounter } from '../../engine/repCounter';

export const EMA_ALPHA = 0.5;          // smoothing of per-frame signals (1 = none)
export const MIN_BAD_FRAMES = 4;       // a fault must last this many frames in a row (debounce)
export const SHOW_FINDINGS_SEC = 4;    // how long a rep's findings stay on screen

/** Landmark indices for one body side. MediaPipe: left = odd, right = even. */
export interface Side { shoulder: number; elbow: number; wrist: number; hip: number; knee: number; ankle: number }
export const LEFT: Side = { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27 };
export const RIGHT: Side = { shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28 };

export interface Text { title: string; what: string; why: string; fix: string }

/** A per-frame fault: the signal stays beyond warn (or high) for MIN_BAD_FRAMES frames within a rep. */
export interface FrameCheck extends Text {
  kind: 'frame'; checkId: string; signal: string; direction: 'above' | 'below';
  warn: number; high: number; joints: (s: Side) => number[];
}
/** A whole-rep check on a rep metric (e.g. range of motion). Always 'info' or 'warning'. */
export interface RepCheck extends Text {
  kind: 'rep'; checkId: string; metric: string; direction: 'above' | 'below';
  warn: number; high: number; joints: (s: Side) => number[];
}
export type Check = FrameCheck | RepCheck;

export interface ExerciseConfig {
  moduleId: ModuleId;
  /** 'best' = use the arm/leg side the camera sees best (side views). 'both' = needs both sides visible. */
  sides: 'best' | 'both';
  required: (s: Side) => number[];
  hiddenMessage: string;
  /** Per-frame signals, in degrees or 0..1 ratios. Must include `primary` (the value that counts reps). */
  signals: (f: PoseFrame, s: Side) => Record<string, number>;
  /** A rep = primary goes below downBelow, then back above upAbove. */
  downBelow: number; upAbove: number;
  /** Rep metrics from the smoothed samples of one rep. */
  repMetrics: (s: Sample[]) => Metrics;
  checks: Check[];
  /** Live metrics shown while exercising. */
  live: (s: Sample) => Metrics;
}

export interface Sample { t: number; v: Record<string, number> }

const ema = (prev: number | undefined, v: number) =>
  prev === undefined || !Number.isFinite(prev) || !Number.isFinite(v) ? v : prev + EMA_ALPHA * (v - prev);

const longestRun = (s: Sample[], bad: (x: Sample) => boolean) => {
  let best = 0, cur = 0;
  for (const x of s) { cur = bad(x) ? cur + 1 : 0; best = Math.max(best, cur); }
  return best;
};

export const min = (s: Sample[], k: string) => Math.min(...s.map(x => x.v[k]).filter(Number.isFinite));
export const max = (s: Sample[], k: string) => Math.max(...s.map(x => x.v[k]).filter(Number.isFinite));
const finiteOr = (v: number, d: number) => (Number.isFinite(v) ? v : d);
export const safeMin = (s: Sample[], k: string, d: number) => finiteOr(min(s, k), d);
export const safeMax = (s: Sample[], k: string, d: number) => finiteOr(max(s, k), d);

/** The side whose required landmarks the camera sees best. */
function pickSide(f: PoseFrame, req: (s: Side) => number[]): Side {
  const score = (s: Side) => req(s).reduce((a, i) => a + (f.landmarks[i]?.visibility ?? 0), 0);
  return score(LEFT) >= score(RIGHT) ? LEFT : RIGHT;
}

export class RepExerciseAnalyzer implements Analyzer {
  private counter: RepCounter;
  private smooth: Record<string, number> = {};
  private buffer: Sample[] = [];
  private reps: RepSummary[] = [];
  private findings: Finding[] = [];
  private lastRepFindings: Finding[] = [];
  private lastRepEndT = -Infinity;
  private side: Side = LEFT;
  private seq = 0;
  private badFrames: Record<string, number> = {}; // per posture check, for live warnings

  constructor(private c: ExerciseConfig) {
    this.counter = new RepCounter(c.downBelow, c.upAbove);
  }

  update(frame: PoseFrame): LiveState {
    const base = { t: frame.t, holdSeconds: 0, repCount: this.reps.length };
    if (frame.landmarks.length < 33) {
      return { ...base, ready: false, message: this.c.hiddenMessage, metrics: {}, activeFindings: [] };
    }
    // Side views: lock onto the better-seen side at the start of each rep, never mid-rep.
    if (this.c.sides === 'best' && this.buffer.length === 0) this.side = pickSide(frame, this.c.required);
    const needed = this.c.sides === 'both'
      ? [...new Set([...this.c.required(LEFT), ...this.c.required(RIGHT)])]
      : this.c.required(this.side);
    if (!visible(frame, needed)) {
      return { ...base, ready: false, message: this.c.hiddenMessage, metrics: {}, activeFindings: [] };
    }

    const raw = this.c.signals(frame, this.side);
    for (const [k, v] of Object.entries(raw)) this.smooth[k] = ema(this.smooth[k], v);
    const sample: Sample = { t: frame.t, v: { ...this.smooth } };
    this.buffer.push(sample);
    if (this.buffer.length > 3000) this.buffer.splice(0, this.buffer.length - 3000);

    const r = this.counter.update(sample.v.primary, frame.t);
    if (r.completed) this.onRep(r.completed.startT, r.completed.endT);

    // Posture checks are flagged while they happen. Range checks still wait for the rep to end.
    const live: Finding[] = [];
    for (const ch of this.c.checks) {
      if (ch.kind !== 'frame') continue;
      const v = sample.v[ch.signal];
      const past = (lim: number) => (ch.direction === 'above' ? v > lim : v < lim);
      this.badFrames[ch.checkId] = past(ch.warn) ? (this.badFrames[ch.checkId] ?? 0) + 1 : 0;
      if (this.badFrames[ch.checkId] >= MIN_BAD_FRAMES) {
        live.push({
          id: `${this.c.moduleId}-live-${ch.checkId}-${this.reps.length + 1}`, moduleId: this.c.moduleId,
          checkId: ch.checkId, rep: this.reps.length + 1, t: frame.t, severity: past(ch.high) ? 'high' : 'warning',
          joints: ch.joints(this.side), title: ch.title, what: ch.what, why: ch.why, fix: ch.fix,
        });
      }
    }
    const recent = frame.t - this.lastRepEndT < SHOW_FINDINGS_SEC ? this.lastRepFindings : [];

    return {
      ...base, ready: true, repCount: this.reps.length,
      message: this.reps.length === 0 ? 'Ready. Start your reps' : `Rep ${this.reps.length} done`,
      metrics: this.c.live(sample),
      activeFindings: [...live, ...recent.filter(x => !live.some(y => y.checkId === x.checkId))],
    };
  }

  private onRep(startT: number, endT: number) {
    const s = this.buffer.filter(x => x.t >= startT && x.t <= endT);
    this.buffer = this.buffer.filter(x => x.t > endT);
    if (s.length < 3) return;
    const index = this.reps.length + 1;
    const metrics: Metrics = { ...this.c.repMetrics(s), durationSec: endT - startT };
    this.reps.push({ index, startT, endT, metrics });

    const bottom = s.reduce((a, b) => (b.v.primary < a.v.primary ? b : a));
    const f: Finding[] = [];
    for (const ch of this.c.checks) {
      let sev: Severity | null = null;
      if (ch.kind === 'frame') {
        const beyond = (lim: number) => (x: Sample) =>
          ch.direction === 'above' ? x.v[ch.signal] > lim : x.v[ch.signal] < lim;
        if (longestRun(s, beyond(ch.warn)) >= MIN_BAD_FRAMES) {
          sev = longestRun(s, beyond(ch.high)) >= MIN_BAD_FRAMES ? 'high' : 'warning';
        }
      } else {
        const v = metrics[ch.metric];
        const past = (lim: number) => (ch.direction === 'above' ? v > lim : v < lim);
        if (Number.isFinite(v) && past(ch.warn)) sev = past(ch.high) ? 'warning' : 'info';
      }
      if (sev) f.push({
        id: `${this.c.moduleId}-${ch.checkId}-${index}-${this.seq++}`, moduleId: this.c.moduleId,
        checkId: ch.checkId, rep: index, t: bottom.t, severity: sev, joints: ch.joints(this.side),
        title: ch.title, what: ch.what, why: ch.why, fix: ch.fix,
      });
    }
    this.findings.push(...f);
    this.lastRepFindings = f;
    this.lastRepEndT = endT;
  }

  finish(): AnalysisResult {
    const summary: Metrics = {};
    if (this.reps.length) {
      for (const k of Object.keys(this.reps[0].metrics)) {
        summary[k] = this.reps.reduce((a, r) => a + r.metrics[k], 0) / this.reps.length;
      }
    }
    return { repCount: this.reps.length, reps: this.reps, findings: [...this.findings], summary };
  }
}
