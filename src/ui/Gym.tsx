import { Link } from 'react-router-dom';
import Figure from './Figure';
import { findModule, GYM, moduleName } from './labels';
import Screen from './Screen';
import { tone } from './theme';

/** The exercises inside GymGuard. */
export default function Gym() {
  return (
    <Screen title="GymGuard" module="gymguard" back docked>
      <p className="mb-4 text-sm text-white/80">Choose an exercise.</p>
      <ul className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
        {GYM.map((id) => {
          const [stage, glow] = tone(id);
          return (
            <li key={id}>
              <Link to={`/monitor/${id}`} className="flex items-center gap-4 rounded-3xl border border-white/15 p-3 transition active:scale-[0.98]" style={{ backgroundColor: stage }}>
                <Figure id={id} glow={glow} className="h-24 w-24 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="kx-wide block text-xl">{moduleName(id)}</span>
                  <span className="mt-1 block text-xs text-white/75">{findModule(id)?.description.replace(/ ?Not a medical tool\./, '')}</span>
                </span>
                <span aria-hidden className="text-2xl" style={{ color: glow }}>›</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Screen>
  );
}
