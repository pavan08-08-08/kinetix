// src/engine/index.ts
// createMonitor(): runs MediaPipe PoseLandmarker on a <video> the UI provides,
// smooths landmarks, applies the visibility gate, and feeds the module analyzer.

import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type {
  Analyzer, AnalysisResult, Landmark, LiveState, ModuleDefinition,
  Monitor, PoseFrame, SessionResult,
} from '../contracts';
import { modules } from '../modules';
import { visible } from './geometry';
import { LandmarkSmoother } from './smoothing';

// ---- Settings ----
const WASM_PATH = `${import.meta.env.BASE_URL}mediapipe/wasm`;
const MODEL_PATH = `${import.meta.env.BASE_URL}models/pose_landmarker_lite.task`;
const MIN_POSE_DETECTION_CONFIDENCE = 0.5;
const MIN_POSE_PRESENCE_CONFIDENCE = 0.5;
const MIN_TRACKING_CONFIDENCE = 0.5;
const FPS_LOG_INTERVAL_MS = 2000;
const LANDMARK_COUNT = 33;

type Delegate = 'GPU' | 'CPU';

// ---- Shared PoseLandmarker (loaded once, reused across sessions for fast restarts) ----
let landmarkerPromise: Promise<PoseLandmarker> | null = null;
let activeDelegate: Delegate | null = null;

async function createLandmarker(delegate: Delegate): Promise<PoseLandmarker> {
  const vision = await FilesetResolver.forVisionTasks(WASM_PATH);
  return PoseLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: MODEL_PATH, delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: MIN_POSE_DETECTION_CONFIDENCE,
    minPosePresenceConfidence: MIN_POSE_PRESENCE_CONFIDENCE,
    minTrackingConfidence: MIN_TRACKING_CONFIDENCE,
    outputSegmentationMasks: false,
  });
}

function getLandmarker(): Promise<PoseLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      try {
        const l = await createLandmarker('GPU');
        activeDelegate = 'GPU';
        console.info('[engine] PoseLandmarker ready on GPU');
        return l;
      } catch (err) {
        console.warn('[engine] GPU unavailable, falling back to CPU', err);
        const l = await createLandmarker('CPU');
        activeDelegate = 'CPU';
        console.info('[engine] PoseLandmarker ready on CPU');
        return l;
      }
    })();
    landmarkerPromise.catch(() => { landmarkerPromise = null; });
  }
  return landmarkerPromise;
}

async function switchToCpu(): Promise<PoseLandmarker> {
  const old = landmarkerPromise ? await landmarkerPromise.catch(() => null) : null;
  try { old?.close(); } catch { /* ignore */ }
  activeDelegate = 'CPU';
  landmarkerPromise = createLandmarker('CPU');
  landmarkerPromise.catch(() => { landmarkerPromise = null; });
  return landmarkerPromise;
}

// ---- Friendly "can't see you" messages ----
function partName(i: number): string {
  if (i <= 10) return 'head';
  if (i <= 12) return 'shoulders';
  if (i <= 14) return 'elbows';
  if (i <= 16) return 'wrists';
  if (i <= 22) return 'hands';
  if (i <= 24) return 'hips';
  if (i <= 26) return 'knees';
  return 'feet';
}

const VIEW_HINT: Record<ModuleDefinition['cameraView'], string> = {
  front45: 'Turn about 45 degrees to the camera',
  front: 'Face the camera',
  side: 'Stand side-on to the camera',
};

function hiddenMessage(def: ModuleDefinition, frame: PoseFrame): string {
  const missing = new Set<string>();
  for (const i of def.requiredLandmarks) {
    if (!visible(frame, [i])) missing.add(partName(i));
  }
  const parts = [...missing].join(', ');
  return `Can't see your ${parts || 'body'}. ${VIEW_HINT[def.cameraView]} and keep your whole body in the frame.`;
}

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// ---- Monitor ----
export function createMonitor(): Monitor {
  let running = false;
  let session = 0;
  let rafId: number | null = null;
  let def: ModuleDefinition | null = null;
  let analyzer: Analyzer | null = null;
  let source: 'live' | 'video' = 'live';
  let startedAt = '';
  let startPerf = 0;
  let firstT: number | null = null;
  let lastT = 0;
  let lastState: LiveState | null = null;
  let analyzerErrorLogged = false;
  const smoother = new LandmarkSmoother();

  function notReady(t: number, message: string): LiveState {
    return {
      t, ready: false, message,
      repCount: lastState?.repCount ?? 0,
      holdSeconds: lastState?.holdSeconds ?? 0,
      metrics: {}, activeFindings: [],
    };
  }

  function cleanup(): void {
    running = false;
    session++;
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
    smoother.reset();
  }

  return {
    async start(video, moduleId, src, onState) {
      if (running) throw new Error('Monitor already running. Call stop() first.');
      const d = modules[moduleId];
      if (!d) throw new Error(`Unknown module: ${moduleId}`);

      running = true;
      const mySession = ++session;
      def = d;
      analyzer = d.createAnalyzer();
      source = src;
      startedAt = new Date().toISOString();
      startPerf = performance.now();
      firstT = null;
      lastT = 0;
      lastState = null;
      analyzerErrorLogged = false;
      smoother.reset();

      onState(notReady(0, 'Loading pose model...'), null);

      let landmarker: PoseLandmarker;
      try {
        landmarker = await getLandmarker();
      } catch (err) {
        cleanup();
        def = null;
        analyzer = null;
        throw err;
      }
      if (!running || mySession !== session) return; // stop() was called while loading

      let lastVideoTime = -1;
      let lastTsMs = 0;
      let gpuRetried = false;
      let fpsFrames = 0;
      let fpsStart = performance.now();

      const loop = (): void => {
        if (!running || mySession !== session || !def || !analyzer) return;
        rafId = requestAnimationFrame(loop);

        if (video.readyState < 2 || video.videoWidth === 0) return; // no frame yet
        if (video.currentTime === lastVideoTime) return;            // duplicate frame
        lastVideoTime = video.currentTime;

        const now = performance.now();
        const t = source === 'video' ? video.currentTime : (now - startPerf) / 1000;
        const tsMs = Math.max(lastTsMs + 1, Math.round(now)); // must always increase
        lastTsMs = tsMs;

        let result;
        try {
          result = landmarker.detectForVideo(video, tsMs);
        } catch (err) {
          if (activeDelegate === 'GPU' && !gpuRetried) {
            gpuRetried = true;
            console.warn('[engine] GPU detection failed, switching to CPU', err);
            if (rafId !== null) cancelAnimationFrame(rafId);
            rafId = null;
            switchToCpu()
              .then((l) => {
                if (running && mySession === session) {
                  landmarker = l;
                  rafId = requestAnimationFrame(loop);
                }
              })
              .catch((e) => console.error('[engine] CPU fallback failed', e));
          } else {
            console.error('[engine] detection error', err);
          }
          return;
        }

        if (import.meta.env.DEV) {
          fpsFrames++;
          if (now - fpsStart >= FPS_LOG_INTERVAL_MS) {
            const fps = (fpsFrames * 1000) / (now - fpsStart);
            console.info(`[engine] ${fps.toFixed(1)} fps (${activeDelegate})`);
            fpsFrames = 0;
            fpsStart = now;
          }
        }

        if (firstT === null) firstT = t;
        lastT = t;

        const raw = result.landmarks[0];
        if (!raw || raw.length < LANDMARK_COUNT) {
          smoother.reset();
          onState(notReady(t, 'No person detected. Step into view.'), null);
          return;
        }

        const landmarks: Landmark[] = smoother.smooth(
          raw.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility ?? 0 })),
          t,
        );
        const frame: PoseFrame = { t, width: video.videoWidth, height: video.videoHeight, landmarks };

        // Visibility gate: hidden joints -> not ready, analyzer not fed, no findings.
        if (!visible(frame, def.requiredLandmarks)) {
          onState(notReady(t, hiddenMessage(def, frame)), frame);
          return;
        }

        let state: LiveState;
        try {
          state = analyzer.update(frame);
        } catch (err) {
          if (!analyzerErrorLogged) {
            console.error(`[engine] ${def.id} analyzer.update failed`, err);
            analyzerErrorLogged = true;
          }
          onState(notReady(t, 'Analysis not available for this module yet.'), frame);
          return;
        }
        lastState = state;
        onState(state, frame);
      };

      rafId = requestAnimationFrame(loop);
    },

    async stop(): Promise<SessionResult> {
      if (!def || !analyzer) throw new Error('Monitor was not started.');
      const d = def;
      const a = analyzer;
      cleanup();

      let analysis: AnalysisResult;
      try {
        analysis = a.finish();
      } catch (err) {
        console.error(`[engine] ${d.id} analyzer.finish failed`, err);
        analysis = { repCount: lastState?.repCount ?? 0, reps: [], findings: [], summary: {} };
      }

      const durationSec = source === 'video'
        ? Math.max(0, lastT - (firstT ?? lastT))
        : (performance.now() - startPerf) / 1000;

      const result: SessionResult = {
        ...analysis,
        id: newId(),
        moduleId: d.id,
        startedAt,
        durationSec: Math.round(durationSec * 10) / 10,
        source,
      };

      def = null;
      analyzer = null;
      lastState = null;
      return result;
    },
  };
}
