import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CategoryScale, Chart, Legend, LinearScale, LineElement, PointElement, Tooltip } from 'chart.js';
import { Line } from 'react-chartjs-2';
import type { ModuleId, SessionResult } from '../contracts';
import { sessionStore } from '../data';
import { modules } from '../modules';
import { moduleName } from './labels';
import { tone } from './theme';
import { geminiInsight, localInsight, scopeName, summarize } from './insights';
import Screen from './Screen';

Chart.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const STEPS = ['Reading your sessions', 'Spotting patterns', 'Writing your insight'];
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** A short read of the numbers. A brief "working" state, then the insight; rule-based wording if there's no network. */
function Insight({ sessions, filter }: { sessions: SessionResult[]; filter: string }) {
  const summary = summarize(sessions, scopeName(filter));
  const key = JSON.stringify(summary);
  const base = localInsight(summary);
  const [state, setState] = useState<{ key: string; text: string | null; done: boolean }>({ key: '', text: null, done: false });
  const [step, setStep] = useState(0);
  useEffect(() => {
    let current = true;
    setState({ key, text: null, done: false });
    setStep(0);
    const ai = geminiInsight(JSON.parse(key) as ReturnType<typeof summarize>);
    const started = Date.now();
    // Always show the working state for a moment, and stop waiting after a few seconds. A late answer still replaces the fallback.
    const finish = (text: string | null) => wait(Math.max(0, 1800 - (Date.now() - started))).then(() => { if (current) setState({ key, text, done: true }); });
    void ai.then(finish);
    void wait(6000).then(() => { if (current) setState((old) => (old.key === key && old.done ? old : { key, text: null, done: true })); });
    const ticker = setInterval(() => setStep((n) => n + 1), 1100);
    return () => { current = false; clearInterval(ticker); };
  }, [key]);
  const ready = state.key === key && state.done;
  const text = ready ? (state.text ?? base) : '';
  return (
    <section aria-label="Insight" aria-busy={!ready} className="mt-3 rounded-xl bg-black/30 p-4">
      <p className="flex items-center gap-2 text-xs text-white/65">
        <span aria-hidden className={`inline-block h-2 w-2 rounded-full bg-amber-300 ${ready ? '' : 'motion-safe:animate-pulse'}`} />
        {ready ? 'Insight' : `${STEPS[step % STEPS.length]}...`}
      </p>
      {ready ? (
        <>
          <p className="mt-1 text-sm leading-relaxed">{text}</p>
          {state.text && <p className="mt-2 text-xs text-white/50">Only counts and averages were used. No video.</p>}
        </>
      ) : (
        <div aria-hidden className="mt-3 space-y-2 motion-safe:animate-pulse">
          <div className="h-3 w-full rounded bg-white/15" /><div className="h-3 w-11/12 rounded bg-white/15" /><div className="h-3 w-2/3 rounded bg-white/15" />
        </div>
      )}
    </section>
  );
}

export default function History() {
  const [filter, setFilter] = useState<ModuleId | ''>('');
  const [sessions, setSessions] = useState<SessionResult[] | null>(null);
  useEffect(() => {
    let current = true;
    sessionStore.list(filter || undefined).then((s) => { if (current) setSessions(s); });
    return () => { current = false; };
  }, [filter]);

  const trend = [...(sessions ?? [])].reverse().slice(-10);
  return (
    <Screen title="History">
      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
      <div>
      <select value={filter} onChange={(e) => setFilter(e.target.value as ModuleId | '')} className="w-full rounded-xl bg-black/40 p-3">
        <option value="">All modules</option>
        {Object.values(modules).map((m) => <option key={m.id} value={m.id}>{moduleName(m.id)}</option>)}
      </select>

      {!!sessions?.length && (
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          {[['Sessions', sessions.length], ['Reps', sessions.reduce((n, s) => n + s.repCount, 0)], ['Deviations', sessions.reduce((n, s) => n + s.findings.length, 0)]].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-black/30 p-3"><p className="text-2xl font-bold">{value}</p><p className="text-xs text-white/65">{label}</p></div>
          ))}
        </div>
      )}

      {!!sessions?.length && <Insight sessions={sessions} filter={filter} />}

      {filter && trend.length > 1 && (
        <div className="mt-3 rounded-xl bg-white p-3">
          <Line data={{
            labels: trend.map((s) => when(s.startedAt)),
            datasets: [
              { label: 'Deviations', data: trend.map((s) => s.findings.length), borderColor: '#e11d48' },
              { label: 'Reps', data: trend.map((s) => s.repCount), borderColor: '#0284c7' },
            ],
          }} options={{ scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } }} />
        </div>
      )}

      </div>
      <div>
      {sessions?.length === 0 && <p className="mt-6 text-center text-white/65">No saved sessions yet.</p>}
      <ul className="mt-3 space-y-2">
        {sessions?.map((s) => (
          <li key={s.id}>
            <Link to={`/result/${s.id}`} className="flex items-center gap-3 rounded-xl bg-black/30 p-4 active:bg-black/50">
              <span aria-hidden className="h-12 w-3 shrink-0 rounded-full" style={{ backgroundColor: tone(s.moduleId)[1] }} />
              <div>
              <p className="font-semibold">{moduleName(s.moduleId)}</p>
              <p className="text-xs text-white/65">{when(s.startedAt)} · {s.repCount} reps · {s.findings.length} deviations</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      </div>
      </div>
    </Screen>
  );
}
