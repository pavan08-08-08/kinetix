import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CategoryScale, Chart, Legend, LinearScale, LineElement, PointElement, Tooltip } from 'chart.js';
import { Line } from 'react-chartjs-2';
import type { ModuleId, SessionResult } from '../contracts';
import { sessionStore } from '../data';
import { modules } from '../modules';
import { moduleName } from './labels';
import { tone } from './theme';
import Screen from './Screen';

Chart.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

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
