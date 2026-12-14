export type ModuleId = 'kinetix' | 'babylift' | 'carelift' | 'crutchwise' | 'deskstrain' | 'spinsafe' | 'bicepcurl' | 'pushup' | 'shoulderpress' | 'lunge';
export type CameraView = 'front45' | 'front' | 'side';
export type Severity = 'info' | 'warning' | 'high';
export type Metrics = Record<string, number>;

export interface Landmark { x: number; y: number; z: number; visibility: number }
/** 33 MediaPipe landmarks. x,y are 0..1 of the frame: multiply by width/height before computing angles. t is in seconds. */
export interface PoseFrame { t: number; width: number; height: number; landmarks: Landmark[] }

export interface Finding {
  id: string; moduleId: ModuleId; checkId: string; rep: number | null; t: number;
  severity: Severity; joints: number[]; title: string; what: string; why: string; fix: string;
}
export interface RepSummary { index: number; startT: number; endT: number; metrics: Metrics }
export interface LiveState {
  t: number; ready: boolean; message: string; repCount: number; holdSeconds: number;
  metrics: Metrics; activeFindings: Finding[];
}
export interface AnalysisResult { repCount: number; reps: RepSummary[]; findings: Finding[]; summary: Metrics }
export interface SessionResult extends AnalysisResult {
  id: string; moduleId: ModuleId; startedAt: string; durationSec: number; source: 'live' | 'video';
}
export interface Analyzer { update(frame: PoseFrame): LiveState; finish(): AnalysisResult }
export interface ModuleDefinition {
  id: ModuleId; name: string; description: string; cameraView: CameraView;
  setupTips: string[]; requiredLandmarks: number[]; createAnalyzer(): Analyzer;
}
export interface Monitor {
  /** The UI sets up the <video> (camera stream or file) and plays it. The engine only reads frames. */
  start(video: HTMLVideoElement, moduleId: ModuleId, source: 'live' | 'video',
        onState: (state: LiveState, frame: PoseFrame | null) => void): Promise<void>;
  stop(): Promise<SessionResult>;
}
export interface SessionStore {
  save(result: SessionResult): Promise<void>;
  list(moduleId?: ModuleId): Promise<SessionResult[]>;   // newest first
  get(id: string): Promise<SessionResult | undefined>;
  remove(id: string): Promise<void>;
  baseline(moduleId: ModuleId, excludeId?: string): Promise<Metrics | null>; // mean summary of last 5
  exposure(moduleId: ModuleId): Promise<Metrics>;        // checkId -> total findings
}
