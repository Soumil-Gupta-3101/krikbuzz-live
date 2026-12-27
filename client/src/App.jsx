import { useEffect, useState } from 'react';

export function App() {
  const [health, setHealth] = useState('checking');

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Health check failed'))))
      .then((data) => {
        if (active) {
          setHealth(data?.status === 'ok' ? 'ok' : 'error');
        }
      })
      .catch(() => {
        if (active) {
          setHealth('error');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen px-4 py-6 md:px-6">
      <div className="mx-auto max-w-[1100px] space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div className="flex items-center gap-3">
            <span className="inline-block h-3 w-3 rounded-full bg-[var(--primary)]" aria-hidden="true" />
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">Krikbuzz Live</h1>
          </div>
          <span
            className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--muted)]"
            aria-live="polite"
          >
            API:{' '}
            <span
              className={
                health === 'ok'
                  ? 'ml-1.5 text-[var(--success)]'
                  : health === 'error'
                    ? 'ml-1.5 text-[var(--error)]'
                    : 'ml-1.5 text-[var(--warning)]'
              }
            >
              {health === 'ok' ? 'Online' : health === 'error' ? 'Unavailable' : 'Checking...'}
            </span>
          </span>
        </header>

        <main className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
            Phase 0 Skeleton
          </p>
          <h2 className="mt-2 text-lg font-bold text-[var(--text)]">
            Live Cricket Match Centre
          </h2>
          <p className="mt-2 text-base text-[var(--muted)]">
            Foundation deployed. Live scoreboard, ball-by-ball commentary, over predictions, fan
            chat, and match Q&amp;A will appear here in upcoming phases.
          </p>
        </main>
      </div>
    </div>
  );
}
