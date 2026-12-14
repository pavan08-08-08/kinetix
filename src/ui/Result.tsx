import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import type { Finding, Metrics, SessionResult } from '../contracts';
import { rewordFindings, sessionStore } from '../data';
import Figure from './Figure';
import { findModule, moduleName, words } from './labels';
import { tone } from './theme';
import Screen from './Screen';

const STYLE: Record<string, string> = { info: 'border-sky-500', warning: 'border-amber-500', high: 'border-rose-500' };

function exportJson(session: SessionResult) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(session, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = `${session.moduleId}-${session.id}.json`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Stat({ value, label }: { value: number | string; label: string }) {
  return <div className="rounded-xl bg-black/25 p-3 text-center"><p className="text-2xl font-bold">{value}</p><p className="text-xs text-white/65">{label}</p></div>;
}

export default function Result() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [session, setSession] = useState<SessionResult | null | undefined>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [baseline, setBaseline] = useState<Metrics | null>(null);
  const [exposure, setExposure] = useState<Metrics>({});
  useEffect(() => {
    let current = true;
    sessionStore.get(id).then(async (s) => {
      if (!current) return;
      setSession(s);
      if (!s) return;
      setFindings(s.findings);
      const [b, e] = await Promise.all([sessionStore.baseline(s.moduleId, s.id), sessionStore.exposure(s.moduleId)]);
      if (!current) return;
      setBaseline(b); setExposure(e);
      // Plainer wording if a backend is reachable; otherwise the originals stay.
      rewordFindings(s.findings).then((f) => { if (current) setFindings(f); }).catch(() => {});
    });
    return () => { current = false; };
  }, [id]);

  if (session === null) return <Screen title="Result" back><p>Loading…</p></Screen>;
  if (!session) return <Screen title="Result" back><p>Session not found.</p></Screen>;

  const compared = Object.entries(session.summary).filter(([k]) => baseline?.[k] !== undefined);
  return (
    <Screen title={`${moduleName(session.moduleId)} result`} module={session.moduleId} back>
      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-8">
      <div>
      <Figure id={session.moduleId} glow={tone(session.moduleId)[1]} flagged={findings.flatMap((f) => f.joints)} className="h-56 w-full lg:h-[26rem]" />
      {findings.length > 0 && <p className="mb-3 text-center text-sm text-white/80">Red joints show where to adjust.</p>}
      <div className="grid grid-cols-3 gap-2">
        <Stat value={session.repCount} label="Reps" />
        <Stat value={`${Math.round(session.durationSec)}s`} label="Duration" />
        <Stat value={findings.length} label="Deviations" />
      </div>
      </div>
      <div>
      {findings.length === 0 && <p className="mt-3 rounded-xl bg-black/25 p-4 text-white">No movement deviations were recorded.</p>}
      {findings.map((f) => (
        <article key={f.id} className={`mt-3 rounded-xl border-l-4 bg-black/25 p-4 text-sm ${STYLE[f.severity]}`}>
          <h2 className="font-semibold">{f.title}{f.rep !== null && ` · rep ${f.rep}`}</h2>
          <p className="mt-1">{f.what}</p>
          <p className="mt-1 text-white/65">{f.why}</p>
          <p className="mt-2 text-sky-300"><b>Try:</b> {f.fix}</p>
        </article>
      ))}
      {compared.length > 0 && (
        <section className="mt-3 rounded-xl bg-black/25 p-4 text-sm">
          <h2 className="mb-1 font-semibold">Compared with your usual</h2>
          {compared.map(([k, v]) => (
            <p key={k} className="flex justify-between gap-3"><span>{words(k)}</span><span>{v.toFixed(1)} <span className="text-white/65">(usual {baseline![k].toFixed(1)})</span></span></p>
          ))}
        </section>
      )}
      {Object.keys(exposure).length > 0 && (
        <section className="mt-3 rounded-xl bg-black/25 p-4 text-sm">
          <h2 className="mb-1 font-semibold">Repeated across all sessions</h2>
          {Object.entries(exposure).map(([k, v]) => <p key={k} className="flex justify-between"><span>{words(k)}</span><span>{v}×</span></p>)}
        </section>
      )}
      {findModule(session.moduleId) && (
        <Link to={`/monitor/${session.moduleId}`} className="mt-4 block rounded-xl bg-white py-4 text-center font-bold text-slate-900">Go again</Link>
      )}
      <div className="mt-3 flex gap-3 text-sm">
        {!Capacitor.isNativePlatform() && <button onClick={() => exportJson(session)} className="flex-1 rounded-xl bg-black/25 py-3">Export JSON</button>}
        <button onClick={async () => { if (confirm('Delete this session?')) { await sessionStore.remove(session.id); navigate('/history', { replace: true }); } }} className="flex-1 rounded-xl bg-rose-900 py-3">Delete</button>
      </div>
      </div>
      </div>
    </Screen>
  );
}
