import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { KeepAwake } from '@capacitor-community/keep-awake';
import type { LiveState, ModuleId, Monitor } from '../contracts';
import { createMonitor } from '../engine';
import { modules } from '../modules';
import { sessionStore } from '../data';
import { drawSkeleton } from './skeleton';
import Screen from './Screen';

const VIEW = { front45: 'Front, turned 45°', front: 'Facing you', side: 'From the side' };

export default function LiveMonitor() {
  const { id } = useParams();
  const module = modules[id as ModuleId];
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
    monitorRef.current?.stop().catch(() => {});
    monitorRef.current = null;
    KeepAwake.allowSleep().catch(() => {});
  }, []);

  if (!module) return <Navigate to="/" replace />;

  async function start() {
    const video = videoRef.current!;
    setBusy(true); setError('');
    const monitor = createMonitor();
    try {
      // Load the tracker before playing a clip, so its first seconds are not missed.
      if (file) { video.pause(); video.currentTime = 0; }
      await monitor.start(video, module.id, file ? 'video' : 'live', (s, frame) => {
        setState(s);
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
    <Screen title={module.name} back>
      <div className={`relative overflow-hidden rounded-xl bg-black ${mirror ? '-scale-x-100' : ''}`}>
        <video ref={videoRef} playsInline muted className="block max-h-[60dvh] min-h-48 w-full object-contain"
               onEnded={() => { void stop(); }} />
        <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full object-contain" />
      </div>

      {error && <p role="alert" className="mt-3 rounded-lg bg-rose-900 p-3 text-sm">{error}</p>}

      {running ? (
        <>
          <p className="mt-3 text-center text-sm text-slate-300">{state?.message || 'Tracking'}</p>
          <div className="mt-2 grid grid-cols-2 gap-3 text-center">
            <div className="rounded-xl bg-slate-800 p-3"><p className="text-3xl font-bold">{state?.repCount ?? 0}</p><p className="text-xs text-slate-400">Reps</p></div>
            <div className="rounded-xl bg-slate-800 p-3"><p className="text-3xl font-bold">{Math.round(state?.holdSeconds ?? 0)}s</p><p className="text-xs text-slate-400">Hold time</p></div>
          </div>
          {state?.activeFindings.map((f) => (
            <p key={f.id} className="mt-2 rounded-lg bg-amber-900 p-3 text-sm"><b>{f.title}.</b> {f.fix}</p>
          ))}
          <button onClick={() => void stop()} disabled={busy} className="mt-4 w-full rounded-xl bg-rose-600 py-4 text-lg font-semibold disabled:opacity-50">Stop and save</button>
        </>
      ) : (
        <>
          <div className="mt-3 rounded-xl bg-slate-800 p-3 text-sm">
            <p className="font-semibold">Camera position: {VIEW[module.cameraView]}</p>
            <ul className="list-disc pl-5 text-slate-300">{module.setupTips.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
          <button onClick={() => void start()} disabled={busy} className="mt-3 w-full rounded-xl bg-sky-600 py-4 text-lg font-semibold disabled:opacity-50">{busy ? 'Loading…' : 'Start'}</button>
          <div className="mt-3 grid grid-cols-2 gap-3 text-center text-sm">
            <button onClick={() => { setFile(null); setFacing(file ? facing : facing === 'user' ? 'environment' : 'user'); }} className="rounded-xl bg-slate-800 py-3">{file ? 'Back to camera' : 'Switch camera'}</button>
            <label className="rounded-xl bg-slate-800 py-3">Use a video file<input type="file" accept="video/*" className="hidden" onChange={pickFile} /></label>
          </div>
        </>
      )}
    </Screen>
  );
}
