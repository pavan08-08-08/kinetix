import type {
  Analyzer, AnalysisResult, Finding, LiveState, Metrics, PoseFrame, RepSummary, Severity,
} from '../../contracts';
import { angle, distance, inclination, visible } from '../../engine/geometry';
import { RepCounter } from '../../engine/repCounter';
import { classifySquat } from '../../ml';
import * as T from './thresholds';

interface Sample { t: number; knee: number; kneeL: number; kneeR: number; trunk: number; ratio: number }

const ema = (prev: number | null, v: number) =>
  prev === null || Number.isNaN(prev) || Number.isNaN(v) ? v : prev + T.EMA_ALPHA * (v - prev);
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const longestRun = (s: Sample[], bad: (x: Sample) => boolean) => {
  let best = 0, cur = 0;
  for (const x of s) { cur = bad(x) ? cur + 1 : 0; best = Math.max(best, cur); }
  return best;
};

const TOO_DEEP = {
  title: 'Going very deep',
  what: 'Your hips went well below your knees.',
  why: 'Going that low can potentially add load on the knees, especially if your back or heels give way.',
  fix: 'Stop when your thighs are about level with the floor.',
};

export class KinetiXAnalyzer implements Analyzer {
  private counter = new RepCounter(T.KNEE_DOWN_BELOW, T.KNEE_UP_ABOVE);
  private buffer: Sample[] = [];
  private smooth: { knee: number | null; kneeL: number | null; kneeR: number | null; trunk: number | null; ratio: number | null } =
    { knee: null, kneeL: null, kneeR: null, trunk: null, ratio: null };
  private reps: RepSummary[] = [];
  private findings: Finding[] = [];
  private lastRepFindings: Finding[] = [];
  private lastRepEndT = -Infinity;
  private seq = 0;
  private leanFrames = 0; // frames in a row beyond the lean limit, for the live warning
  private deepFrames = 0;

  update(frame: PoseFrame): LiveState {
    const base = { t: frame.t, holdSeconds: 0 };
    const legsSeen = T.LEGS.every(i => (frame.landmarks[i]?.visibility ?? 0) >= T.LEG_MIN_VISIBILITY);
    if (frame.landmarks.length < 33 || !visible(frame, T.TORSO) || !legsSeen) {
      return { ...base, ready: false, message: 'Step back until your whole body is in the frame',
        repCount: this.reps.length, metrics: {}, activeFindings: [] };
    }
    // geometry.ts takes landmark INDICES (Member 1's current version)
    const kneeL = angle(T.L_HIP, T.L_KNEE, T.L_ANKLE, frame);
    const kneeR = angle(T.R_HIP, T.R_KNEE, T.R_ANKLE, frame);
    const trunk = (inclination(T.L_HIP, T.L_SHOULDER, frame) + inclination(T.R_HIP, T.R_SHOULDER, frame)) / 2;
    const ankleGap = distance(T.L_ANKLE, T.R_ANKLE, frame);
    const kneeGap = distance(T.L_KNEE, T.R_KNEE, frame);
    const ratioRaw = ankleGap > T.MIN_ANKLE_GAP_FRAC * frame.width ? kneeGap / ankleGap : NaN;

    const s = this.smooth;
    s.kneeL = ema(s.kneeL, kneeL); s.kneeR = ema(s.kneeR, kneeR);
    s.knee = ema(s.knee, (kneeL + kneeR) / 2);
    s.trunk = ema(s.trunk, trunk); s.ratio = ema(s.ratio, ratioRaw);
    const sample: Sample = { t: frame.t, knee: s.knee!, kneeL: s.kneeL!, kneeR: s.kneeR!, trunk: s.trunk!, ratio: s.ratio! };
    this.buffer.push(sample);
    if (this.buffer.length > 3000) this.buffer.splice(0, this.buffer.length - 3000);

    const r = this.counter.update(sample.knee, frame.t);
    if (r.completed) this.onRep(r.completed.startT, r.completed.endT);

    let active = frame.t - this.lastRepEndT < 4 ? this.lastRepFindings : [];
    this.deepFrames = sample.knee < T.DEEP_WARN ? this.deepFrames + 1 : 0;
    if (this.deepFrames >= 2) {
      active = [{
        id: `kinetix-live-deep-${this.reps.length + 1}`, moduleId: 'kinetix', checkId: 'squat_too_deep',
        rep: this.reps.length + 1, t: frame.t, severity: 'warning', joints: [T.L_KNEE, T.R_KNEE, T.L_HIP, T.R_HIP],
        ...TOO_DEEP,
      }, ...active.filter(x => x.checkId !== 'squat_too_deep')];
    }
    // Flag a forward lean while it is happening. The saved record is still made per rep in onRep().
    this.leanFrames = sample.trunk > T.TRUNK_WARN ? this.leanFrames + 1 : 0;
    if (this.leanFrames >= T.MIN_BAD_FRAMES) {
      active = [{
        id: `kinetix-live-trunk-${this.reps.length + 1}`, moduleId: 'kinetix', checkId: 'trunk_inclination',
        rep: this.reps.length + 1, t: frame.t, severity: sample.trunk > T.TRUNK_HIGH ? 'high' : 'warning',
        joints: [T.L_SHOULDER, T.R_SHOULDER, T.L_HIP, T.R_HIP],
        title: 'Leaning too far forward',
        what: 'Your upper body is tilted far forward.',
        why: 'A large forward lean can potentially shift more load onto the lower back.',
        fix: 'Keep your chest up, look slightly ahead, and sit your hips back and down.',
      }, ...active.filter(x => x.checkId !== 'trunk_inclination')];
    }
    return {
      ...base, ready: true,
      message: this.reps.length === 0 ? 'Ready. Start squatting' : `Rep ${this.reps.length} done`,
      repCount: this.reps.length,
      metrics: { kneeAngle: sample.knee, trunkInclination: sample.trunk, kneeAnkleRatio: Number.isNaN(sample.ratio) ? 1 : sample.ratio },
      activeFindings: active,
    };
  }

  private onRep(startT: number, endT: number) {
    const s = this.buffer.filter(x => x.t >= startT && x.t <= endT);
    if (s.length < 3) return;
    const index = this.reps.length + 1;
    const bottom = s.reduce((a, b) => (b.knee < a.knee ? b : a));
    const ratios = s.map(x => x.ratio).filter(Number.isFinite);
    const metrics: Metrics = {
      kneeAngleMin: bottom.knee,
      trunkInclinationMax: Math.max(...s.map(x => x.trunk)),
      kneeAnkleRatioMin: ratios.length ? Math.min(...ratios) : 1, // 1 = "no evidence of caving"
      leftRightDiff: Math.abs(bottom.kneeL - bottom.kneeR),
      durationSec: endT - startT,
    };
    this.reps.push({ index, startT, endT, metrics });

    const f: Finding[] = [];
    const mk = (checkId: string, severity: Severity, joints: number[], title: string, what: string, why: string, fix: string) =>
      f.push({ id: `kinetix-${checkId}-${index}-${this.seq++}`, moduleId: 'kinetix', checkId, rep: index,
        t: bottom.t, severity, joints, title, what, why, fix });

    if (T.KNEE_ALIGNMENT_ON && longestRun(s, x => x.ratio < T.KNEE_ANKLE_RATIO_WARN) >= T.MIN_BAD_FRAMES) {
      const high = longestRun(s, x => x.ratio < T.KNEE_ANKLE_RATIO_HIGH) >= T.MIN_BAD_FRAMES;
      mk('knee_alignment', high ? 'high' : 'warning', [T.L_KNEE, T.R_KNEE],
        'Knees moving inward',
        'Your knees moved closer together than your feet on the way down or up.',
        'Knees collapsing inward can potentially put uneven load on the knee joints.',
        'Push your knees out in line with your toes and keep your feet planted.');
    }
    if (longestRun(s, x => x.trunk > T.TRUNK_WARN) >= T.MIN_BAD_FRAMES) {
      const high = longestRun(s, x => x.trunk > T.TRUNK_HIGH) >= T.MIN_BAD_FRAMES;
      mk('trunk_inclination', high ? 'high' : 'warning', [T.L_SHOULDER, T.R_SHOULDER, T.L_HIP, T.R_HIP],
        'Leaning too far forward',
        'Your upper body tilted far forward during the squat.',
        'A large forward lean can potentially shift more load onto the lower back.',
        'Keep your chest up, look slightly ahead, and sit your hips back and down.');
    }
    if (metrics.kneeAngleMin < T.DEEP_WARN) {
      mk('squat_too_deep', 'warning', [T.L_KNEE, T.R_KNEE, T.L_HIP, T.R_HIP],
        TOO_DEEP.title, TOO_DEEP.what, TOO_DEEP.why, TOO_DEEP.fix);
    }
    if (metrics.kneeAngleMin > T.DEPTH_WARN) {
      mk('squat_depth', metrics.kneeAngleMin > T.DEPTH_HIGH ? 'warning' : 'info', [T.L_KNEE, T.R_KNEE],
        'Shallow squat',
        'You did not bend your knees very deeply on this rep.',
        'Shallow reps train less of the movement; they are not unsafe by themselves.',
        'If it feels comfortable, lower until your thighs are close to parallel with the floor.');
    }
    // Optional ML hint: off unless USE_ML. Only adds an info finding when the rules found nothing.
    if (T.USE_ML && f.length === 0) {
      const c = classifySquat(metrics);
      if (c && c.label !== 'good' && c.confidence >= T.ML_MIN_CONFIDENCE) {
        const knees = c.label === 'knees_in';
        mk(knees ? 'knee_alignment' : 'trunk_inclination', 'info', knees ? [T.L_KNEE, T.R_KNEE] : [T.L_SHOULDER, T.L_HIP],
          knees ? 'Knees may be moving inward' : 'You may be leaning forward',
          'The movement pattern looks similar to examples of this issue.',
          'This is a pattern match, not a measurement.',
          knees ? 'Push your knees out in line with your toes.' : 'Keep your chest up and sit your hips back.');
      }
    }
    this.findings.push(...f);
    this.lastRepFindings = f;
    this.lastRepEndT = endT;
    this.buffer = this.buffer.filter(x => x.t > endT);
  }

  finish(): AnalysisResult {
    const out = [...this.findings];
    if (this.reps.length >= T.CONSISTENCY_MIN_REPS) {
      const medDepth = median(this.reps.map(r => r.metrics.kneeAngleMin));
      const medDur = median(this.reps.map(r => r.metrics.durationSec));
      for (const r of this.reps) {
        let what = '';
        if (Math.abs(r.metrics.kneeAngleMin - medDepth) > T.DEPTH_VARIATION_DEG) what = 'Your depth on this rep was quite different from your other reps.';
        else if (medDur > 0 && Math.abs(r.metrics.durationSec - medDur) / medDur > T.DURATION_VARIATION) what = 'The speed of this rep was quite different from your other reps.';
        if (what) out.push({
          id: `kinetix-rep_consistency-${r.index}-${this.seq++}`, moduleId: 'kinetix', checkId: 'rep_consistency',
          rep: r.index, t: r.startT, severity: 'info', joints: [T.L_KNEE, T.R_KNEE], title: 'Uneven rep',
          what, why: 'Reps that vary a lot can mean fatigue or an unbalanced movement.',
          fix: 'Slow down, keep the same depth and tempo, and rest if you are tired.',
        });
      }
    }
    const summary: Metrics = {};
    if (this.reps.length) {
      for (const k of Object.keys(this.reps[0].metrics)) {
        summary[k] = this.reps.reduce((a, r) => a + r.metrics[k], 0) / this.reps.length;
      }
    }
    return { repCount: this.reps.length, reps: this.reps, findings: out, summary };
  }
}
