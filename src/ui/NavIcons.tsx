const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

/** A figure mid-squat: the app's own "home". */
export const HomeIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden {...line}>
    <circle cx="12" cy="4.5" r="2.2" fill="currentColor" stroke="none" />
    <path d="M5 10h14M12 9v5M12 14l-5 2 1 5M12 14l5 2-1 5" />
  </svg>
);

/** Rising bars with a trend line: your history. */
export const HistoryIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden {...line}>
    <path d="M5 20v-5M12 20v-8M19 20v-11" strokeWidth="3.4" />
    <path d="M4 9l6-4 4 2 6-4" />
  </svg>
);
