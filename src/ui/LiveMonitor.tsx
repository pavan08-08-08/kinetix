import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { KeepAwake } from '@capacitor-community/keep-awake';
import type { LiveState, ModuleId, Monitor } from '../contracts';
import { createMonitor } from '../engine';
import { sessionStore } from '../data';
import { coach, hush, primeVoice, say } from './voice';
import { drawSkeleton } from './skeleton';
import { findModule, moduleName } from './labels';
import Figure from './Figure';
import { tone } from './theme';
import Screen from './Screen';

const COUNTDOWN = 5;

const VIEW = { front45: 'Front, turned 45°', front: 'Facing you', side: 'From the side' };

export default function LiveMonitor() {
  const { id } = useParams();
  const module = findModule(id ?? '');
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const monitorRef = useRef<Monitor | null>(null);
  const [facing, setFacing] = useState<'user' | 'environment'>('environment');
  const [file, setFile] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<LiveState | null>(null);
  const [error, setError] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [voice, setVoice] = useState(true);
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const spoken = useRef(new Map<string, number>()); // check -> when it was last spoken
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const clipEnded = useRef(false); // lets an alert from the last rep finish

  // Camera preview, or the chosen video file.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    setError('');
    if (file) { video.src = file; return () => { video.removeAttribute('src'); video.load(); URL.revokeObjectURL(file); }; }
    let cancelled = false;
    let stream: MediaStream | null = null;
    if (!navigator.mediaDevices) { setError('Camera needs a secure (https) page.'); return; }
    navigator.mediaDevices
      .getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } } })
      .then((s) => {
        if (cancelled) { s.getTracks().forEach((t) => t.stop()); return; }
        stream = s;
        video.srcObject = s;
        video.play().catch(() => {});
      })
      .catch((e: DOMException) => {
        if (!cancelled) setError(e.name === 'NotAllowedError' ? 'Camera permission was denied. Allow it in settings.' : 'No camera available. Use a video file instead.');
      });
    return () => { cancelled = true; stream?.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
  }, [facing, file]);

  // Leaving the screen while running.
  useEffect(() => () => {
    clearTimeout(timerRef.current);
    if (!clipEnded.current) hush();
    monitorRef.current?.stop().catch(() => {});
    monitorRef.current = null;
    KeepAwake.allowSleep().catch(() => {});
  }, []);

  if (!module) return <Navigate to="/" replace />;

  // Gives you time to step back into the frame. Clips start at once.
  function begin(left: number) {
    setCountdown(left);
    if (left <= 0) { void start(); return; }
    timerRef.current = setTimeout(() => begin(left - 1), 1000);
  }

  function cancelCountdown() {
    clearTimeout(timerRef.current);
    setCountdown(0);
  }

  // Warnings and serious errors are spoken; minor ('info') notes are not. say() refuses while a voice is talking.
  function announce(s: LiveState) {
    if (!voiceRef.current) return;
    const f = s.activeFindings.find((x) => x.severity === 'high') ?? s.activeFindings.find((x) => x.severity === 'warning');
    if (!f) return;
    const now = Date.now();
    if (now - (spoken.current.get(f.checkId) ?? 0) < 7000) return;
    if (say(coach(f.checkId, f.fix), f.checkId)) spoken.current.set(f.checkId, now);
  }

  async function start() {
    const video = videoRef.current!;
    setBusy(true); setError('');
    spoken.current.clear();
    clipEnded.current = false;
    const monitor = createMonitor();
    try {
      // Load the tracker before playing a clip, so its first seconds are not missed.
      if (file) { video.pause(); video.currentTime = 0; }
      await monitor.start(video, module!.id as ModuleId, file ? 'video' : 'live', (s, frame) => {
        setState(s);
        announce(s);
        if (canvasRef.current) drawSkeleton(canvasRef.current, frame, s.activeFindings);
      });
      monitorRef.current = monitor;
      if (file) await video.play();
      setRunning(true);
      KeepAwake.keepAwake().catch(() => {});
    } catch (e) {
      console.error(e);
      monitorRef.current = null;
      monitor.stop().catch(() => {});
      setError('Could not start movement tracking.');
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    const monitor = monitorRef.current;
    if (!monitor) return;
    monitorRef.current = null;
    if (!clipEnded.current) hush();
    setBusy(true);
    try {
      const result = await monitor.stop();
      await sessionStore.save(result);
      navigate(`/result/${result.id}`, { replace: true });
    } catch (e) {
      console.error(e);
      setError('Could not save this session.');
      setRunning(false); setBusy(false);
    }
  }

  function pickFile(e: ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0];
    if (chosen) setFile(URL.createObjectURL(chosen));
  }

  const mirror = !file && facing === 'user';
  return (
    <Screen title={moduleName(module.id)} module={module.id} back docked>
      <div className="lg:grid lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
      <div className="min-w-0">
      <div className={`relative overflow-hidden rounded-xl bg-black ${mirror ? '-scale-x-100' : ''}`}>
        <video ref={videoRef} playsInline muted className="block max-h-[60dvh] min-h-48 lg:max-h-[68dvh] lg:min-h-[26rem] w-full object-contain"
               onEnded={() => { clipEnded.current = true; void stop(); }} />
        <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full object-contain" />
        {countdown > 0 && (
          <p className={`absolute inset-0 flex items-center justify-center bg-black/40 text-8xl font-bold ${mirror ? '-scale-x-100' : ''}`}>{countdown}</p>
        )}
        {running && (
          <span className={`absolute left-2 top-2 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold ${mirror ? '-scale-x-100' : ''}`}>
            <span className="text-rose-500">●</span> {Math.floor((state?.t ?? 0) / 60)}:{String(Math.floor((state?.t ?? 0) % 60)).padStart(2, '0')}
          </span>
        )}
      </div>

      {error && <p role="alert" className="mt-3 rounded-lg bg-rose-900 p-3 text-sm">{error}</p>}

      </div>
      <div className="min-w-0">
      {running ? (
        <>
          <p className={`mt-3 rounded-full py-2 text-center text-sm font-semibold ${state?.activeFindings.length ? 'bg-amber-900 text-amber-100' : state?.ready ? 'bg-emerald-900 text-emerald-100' : 'bg-black/25 text-white/80'}`}>
            {state?.message || (state?.activeFindings.length ? 'Adjust your movement' : state?.ready ? 'Looking good' : 'Getting ready')}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-3 text-center">
            <div className="rounded-xl bg-black/25 p-3"><p className="text-3xl font-bold">{state?.repCount ?? 0}</p><p className="text-xs text-white/60">Reps</p></div>
            <div className="rounded-xl bg-black/25 p-3"><p className="text-3xl font-bold">{Math.round(state?.holdSeconds ?? 0)}s</p><p className="text-xs text-white/60">Hold time</p></div>
          </div>
          {state?.activeFindings.map((f) => (
            <p key={f.id} className="mt-2 rounded-lg bg-amber-900 p-3 text-sm"><b>{f.title}.</b> {f.fix}</p>
          ))}
          <button onClick={() => void stop()} disabled={busy} className="mt-4 w-full rounded-xl bg-rose-600 py-4 text-lg font-semibold disabled:opacity-50">Stop and save</button>
        </>
      ) : (
        <>
          <div className="mt-3 rounded-xl bg-black/25 p-3 text-sm">
            <div className="flex items-center gap-3">
              <Figure id={module.id} glow={tone(module.id)[1]} className="h-24 w-24 shrink-0" />
              <p className="font-semibold">Camera position: {VIEW[module.cameraView]}</p>
            </div>
            <ul className="list-disc pl-5 text-white/80">{module.setupTips.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
          {countdown > 0 ? (
            <button onClick={cancelCountdown} className="mt-3 w-full rounded-xl bg-black/40 py-4 text-lg font-semibold">Cancel</button>
          ) : (
            <button onClick={() => { primeVoice(); if (file) void start(); else begin(COUNTDOWN); }} disabled={busy} className="mt-3 w-full rounded-xl bg-white text-slate-900 py-4 text-lg font-semibold disabled:opacity-50">{busy ? 'Loading…' : 'Start'}</button>
          )}
          <label className="mt-3 flex items-center justify-between rounded-xl bg-black/25 p-3 text-sm">
            Voice alerts for errors<input type="checkbox" checked={voice} onChange={(e) => { setVoice(e.target.checked); if (!e.target.checked) hush(); }} className="h-5 w-5" />
          </label>
          <div className={`mt-3 grid grid-cols-2 gap-3 text-center text-sm ${countdown > 0 || busy ? 'pointer-events-none opacity-40' : ''}`}>
            <button onClick={() => { setFile(null); setFacing(file ? facing : facing === 'user' ? 'environment' : 'user'); }} className="rounded-xl bg-black/25 py-3">{file ? 'Back to camera' : 'Switch camera'}</button>
            <label className="rounded-xl bg-black/25 py-3">Use a video file<input type="file" accept="video/*" className="hidden" onChange={pickFile} /></label>
          </div>
        </>
      )}
      </div>
      </div>
    </Screen>
  );
}
