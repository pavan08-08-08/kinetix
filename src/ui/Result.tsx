import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { Metrics, SessionResult } from '../contracts';
import { sessionStore } from '../data';
import { modules } from '../modules';
import Screen from './Screen';

function exportJson(session: SessionResult) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(session, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = `${session.moduleId}-${session.id}.json`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Result() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [session, setSession] = useState<SessionResult | null | undefined>(null);
  const [baseline, setBaseline] = useState<Metrics | null>(null);
  const [exposure, setExposure] = useState<Metrics>({});
  useEffect(() => {
    sessionStore.get(id).then(async (s) => {
      setSession(s);
      if (!s) return;
      setBaseline(await sessionStore.baseline(s.moduleId, s.id));
      setExposure(await sessionStore.exposure(s.moduleId));
    });
  }, [id]);

  if (session === null) return <Screen title="Result" back><p>Loading…</p></Screen>;
  if (!session) return <Screen title="Result" back><p>Session not found.</p></Screen>;

  const compared = Object.entries(session.summary).filter(([k]) => baseline?.[k] !== undefined);
  return (
    <Screen title={`${modules[session.moduleId].name} result`} back>
      <p className="rounded-xl bg-slate-800 p-4">{session.repCount} reps · {Math.round(session.durationSec)} seconds</p>
      {session.findings.length === 0 && <p className="mt-3 text-slate-300">No movement deviations were recorded.</p>}
      {session.findings.map((f) => (
        <article key={f.id} className="mt-3 rounded-xl bg-slate-800 p-4 text-sm">
          <h2 className="font-semibold">{f.title}{f.rep !== null && ` · rep ${f.rep}`}</h2>
          <p>{f.what}</p><p className="text-slate-400">{f.why}</p><p className="mt-1 text-sky-300">{f.fix}</p>
        </article>
      ))}
      {compared.length > 0 && (
        <section className="mt-3 rounded-xl bg-slate-800 p-4 text-sm">
          <h2 className="font-semibold">Compared with your earlier sessions</h2>
          {compared.map(([k, v]) => <p key={k}>{k}: {v.toFixed(1)} (usual {baseline![k].toFixed(1)})</p>)}
        </section>
      )}
      {Object.keys(exposure).length > 0 && (
        <section className="mt-3 rounded-xl bg-slate-800 p-4 text-sm">
          <h2 className="font-semibold">Repeated deviations over all sessions</h2>
          {Object.entries(exposure).map(([k, v]) => <p key={k}>{k.replaceAll('_', ' ')}: {v}</p>)}
        </section>
      )}
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <button onClick={() => exportJson(session)} className="rounded-xl bg-slate-800 py-3">Export JSON</button>
        <button onClick={async () => { if (confirm('Delete this session?')) { await sessionStore.remove(session.id); navigate(-1); } }} className="rounded-xl bg-rose-900 py-3">Delete</button>
      </div>
    </Screen>
  );
}
