import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CategoryScale, Chart, Legend, LinearScale, LineElement, PointElement, Tooltip } from 'chart.js';
import { Line } from 'react-chartjs-2';
import type { ModuleId, SessionResult } from '../contracts';
import { sessionStore } from '../data';
import { modules } from '../modules';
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
      <select value={filter} onChange={(e) => setFilter(e.target.value as ModuleId | '')} className="w-full rounded-xl bg-slate-800 p-3">
        <option value="">All modules</option>
        {Object.values(modules).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>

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

      {sessions?.length === 0 && <p className="mt-6 text-center text-slate-400">No saved sessions yet.</p>}
      <ul className="mt-3 space-y-2">
        {sessions?.map((s) => (
          <li key={s.id}>
            <Link to={`/result/${s.id}`} className="block rounded-xl bg-slate-800 p-4">
              <p className="font-semibold">{modules[s.moduleId].name}</p>
              <p className="text-xs text-slate-400">{when(s.startedAt)} · {s.repCount} reps · {s.findings.length} deviations</p>
            </Link>
          </li>
        ))}
      </ul>
    </Screen>
  );
}
