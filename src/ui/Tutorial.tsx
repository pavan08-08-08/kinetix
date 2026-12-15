import { useEffect, useRef, useState } from 'react';
import { checks } from './checks';
import { findModule, GYM, moduleName, type Card } from './labels';

/** Clips that have no sound track. */
const SILENT = new Set(['kinetix']);
const file = (id: string, ext: 'mp4' | 'jpg') => `${import.meta.env.BASE_URL}tutorials/${id}.${ext}`;

const icon = 'h-6 w-6 fill-current';
const PlayIcon = () => <svg viewBox="0 0 24 24" className={icon} aria-hidden><path d="M8 5v14l11-7z" /></svg>;
const SoundIcon = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" />
    {on ? <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /> : <path d="m17 9 5 6m0-6-5 6" />}
  </svg>
);

/** A phone-shaped player: plays while on screen, tilts as you scroll, slows down to 0.5x. */
function Player({ id, glow }: { id: string; glow: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const wanted = useRef(true); // false once the person pauses it
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [slow, setSlow] = useState(false);
  const silent = SILENT.has(id);

  useEffect(() => { if (video.current) video.current.muted = muted; }, [muted]);
  useEffect(() => { if (video.current) video.current.playbackRate = slow ? 0.5 : 1; }, [slow]);

  // Save battery: only play while the clip is on screen.
  useEffect(() => {
    const v = video.current!, box = frame.current!;
    const seen = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && wanted.current) void v.play().catch(() => {});
      else v.pause();
    }, { threshold: 0.55 });
    seen.observe(box);
    return () => seen.disconnect();
  }, []);

  // The frame turns slightly as it moves through the screen.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = frame.current!;
    let raf = 0;
    const tilt = () => {
      raf = 0;
      const r = box.getBoundingClientRect();
      const off = Math.max(-1, Math.min(1, (r.top + r.height / 2 - window.innerHeight / 2) / window.innerHeight));
      box.style.transform = `rotateY(${(-off * 16).toFixed(2)}deg) rotateX(${(off * 7).toFixed(2)}deg)`;
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(tilt); };
    tilt();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf); };
  }, []);

  const toggle = () => {
    const v = video.current!;
    if (v.paused) { wanted.current = true; void v.play().catch(() => {}); } else { wanted.current = false; v.pause(); }
  };

  return (
    <div className="relative mx-auto shrink-0" style={{ perspective: '1000px' }}>
      <div aria-hidden className="absolute -inset-5 rounded-[3rem] opacity-45 blur-3xl" style={{ backgroundColor: glow }} />
      <div ref={frame} className="relative overflow-hidden rounded-[2rem] border-[6px] border-black/70 bg-black shadow-2xl"
        style={{ height: 'min(62dvh, 500px)', aspectRatio: '9 / 16', willChange: 'transform' }}>
        <img src={file(id, 'jpg')} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-125 object-cover opacity-70 blur-2xl" />
        <video ref={video} src={file(id, 'mp4')} poster={file(id, 'jpg')} muted loop playsInline preload="metadata"
          aria-label={`${moduleName(id)} tutorial video`} className="absolute inset-0 h-full w-full object-contain"
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
          onLoadedMetadata={(e) => { e.currentTarget.playbackRate = slow ? 0.5 : 1; }}
          onTimeUpdate={(e) => { const v = e.currentTarget; if (bar.current && v.duration) bar.current.style.transform = `scaleX(${v.currentTime / v.duration})`; }} />
        <button type="button" onClick={toggle} aria-label={playing ? 'Pause tutorial' : 'Play tutorial'} className="absolute inset-0 grid place-items-center">
          <span className={`grid h-16 w-16 place-items-center rounded-full bg-black/55 text-white backdrop-blur transition duration-300 ${playing ? 'scale-75 opacity-0' : 'scale-100 opacity-100'}`}><PlayIcon /></span>
        </button>
        {!silent && (
          <button type="button" onClick={() => setMuted((m) => !m)} aria-pressed={!muted} aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
            className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full bg-black/55 text-white backdrop-blur active:scale-90"><SoundIcon on={!muted} /></button>
        )}
        <button type="button" onClick={() => setSlow((s) => !s)} aria-pressed={slow} aria-label="Slow motion"
          className="absolute bottom-4 left-2 h-11 min-w-11 rounded-full bg-black/55 px-3 text-sm font-bold text-white backdrop-blur active:scale-90"
          style={slow ? { backgroundColor: glow, color: '#111' } : undefined}>{slow ? '0.5×' : '1×'}</button>
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-1.5 bg-white/20">
          <div ref={bar} className="h-full origin-left transition-transform duration-300 ease-linear" style={{ backgroundColor: glow, transform: 'scaleX(0)' }} />
        </div>
      </div>
    </div>
  );
}

/** "How to do it": a short video for each module, and for each GymGuard exercise. */
export default function Tutorial({ module, glow }: { module: Card; stage: string; glow: string }) {
  const group = module.id === 'gymguard';
  const ids = group ? GYM : [module.id];
  const [pick, setPick] = useState(0);
  useEffect(() => setPick(0), [module.id]);
  const id = ids[Math.min(pick, ids.length - 1)];
  const list = checks(id);
  const tip = findModule(id)?.setupTips[0];

  return (
    <section aria-label="How to do it" className="mx-auto max-w-5xl px-5 pt-12">
      <h2 className="kx-wide text-2xl lg:text-4xl">How to do it</h2>
      {group && (
        <div role="tablist" aria-label="Exercise" className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
          {ids.map((x, i) => (
            <button key={x} role="tab" aria-selected={i === pick} onClick={() => setPick(i)}
              className="h-11 shrink-0 rounded-full border px-4 text-sm font-bold transition active:scale-95"
              style={i === pick ? { backgroundColor: glow, borderColor: glow, color: '#111' } : { borderColor: 'rgba(255,255,255,.3)' }}>{moduleName(x)}</button>
          ))}
        </div>
      )}
      <div className="mt-8 flex flex-col items-center gap-8 lg:flex-row lg:justify-center lg:gap-20">
        <Player key={id} id={id} glow={glow} />
        <div className="w-full max-w-md">
          <p className="kx-wide text-4xl lg:text-6xl">{moduleName(id)}</p>
          <p className="mt-6 text-sm text-white/70">What the camera checks</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {list.map((c) => <li key={c.label} className="rounded-full border px-3 py-1.5 text-sm" style={{ borderColor: glow }}>{c.label}</li>)}
          </ul>
          {tip && (
            <p className="mt-6 rounded-2xl bg-black/25 p-4 text-sm leading-relaxed">
              <span className="mb-1 block text-xs text-white/60">Where to put the phone</span>{tip}
            </p>
          )}
          <p className="mt-4 text-xs text-white/55">Tap the video to pause. Use 1× to switch to slow motion.</p>
        </div>
      </div>
    </section>
  );
}
