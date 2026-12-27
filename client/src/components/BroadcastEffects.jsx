import { useEffect } from 'react';

/**
 * Non-blocking broadcast event overlays for FOUR, SIX, WICKET (< 2.5 s) and MATCH WIN (< 5 s, dismissible).
 * @param {{
 *   event: {
 *     kind: 'four' | 'six' | 'wicket' | 'win',
 *     title: string,
 *     subtitle: string,
 *     detail?: string,
 *   } | null,
 *   onDismiss: () => void,
 * }} props
 */
export function BroadcastEffects({ event, onDismiss }) {
  useEffect(() => {
    if (!event) return undefined;
    const duration = event.kind === 'win' ? 4800 : 2200;
    const timer = setTimeout(onDismiss, duration);

    function handleKey(e) {
      if (e.key === 'Escape') {
        onDismiss();
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKey);
    };
  }, [event, onDismiss]);

  if (!event) return null;

  if (event.kind === 'four') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-20 z-40 flex justify-center px-4"
      >
        <div className="animate-four-sweep w-full max-w-md overflow-hidden rounded-2xl border-2 border-[var(--pitch)] bg-[var(--pitch)] px-6 py-4 text-center text-white shadow-2xl">
          <p className="text-3xl font-extrabold tracking-tight">FOUR!</p>
          <p className="mt-0.5 text-sm font-semibold opacity-95">{event.subtitle}</p>
        </div>
      </div>
    );
  }

  if (event.kind === 'six') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center px-4"
      >
        <div className="animate-six-arc absolute h-8 w-8 rounded-full border-2 border-white bg-[var(--six)] shadow-lg" />
        <div className="animate-banner-pop w-full max-w-md rounded-2xl border-2 border-[var(--gold)] bg-[var(--six)] px-6 py-5 text-center text-white shadow-2xl">
          <p className="text-4xl font-extrabold tracking-tight">SIX!</p>
          <p className="mt-1 text-sm font-semibold opacity-95">{event.subtitle}</p>
        </div>
      </div>
    );
  }

  if (event.kind === 'wicket') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-20 z-40 flex justify-center px-4"
      >
        <div className="animate-banner-pop flex w-full max-w-md items-center gap-4 rounded-2xl border-2 border-[var(--wicket)] bg-[var(--wicket)] px-5 py-4 text-white shadow-2xl">
          <svg
            viewBox="0 0 64 56"
            className="h-12 w-14 shrink-0"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <rect x="14" y="12" width="5" height="38" rx="2" fill="#FFF8EE" className="animate-stump-left" />
            <rect x="29" y="12" width="5" height="38" rx="2" fill="#FFF8EE" />
            <rect x="44" y="12" width="5" height="38" rx="2" fill="#FFF8EE" className="animate-stump-right" />
            <rect x="12" y="8" width="18" height="3" rx="1.5" fill="#FACC15" className="animate-stump-left" />
            <rect x="33" y="8" width="18" height="3" rx="1.5" fill="#FACC15" className="animate-stump-right" />
          </svg>
          <div className="min-w-0 flex-1">
            <p className="text-2xl font-extrabold tracking-tight">WICKET!</p>
            <p className="truncate text-sm font-semibold">{event.subtitle}</p>
            {event.detail && <p className="text-xs opacity-90">{event.detail}</p>}
          </div>
        </div>
      </div>
    );
  }

  // MATCH WIN (dismissible)
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-4"
    >
      <div className="pointer-events-auto relative w-full max-w-lg overflow-hidden rounded-2xl border-2 border-[#1F2937] bg-[var(--gold)] px-6 py-5 text-[#1F2937] shadow-2xl">
        <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-around opacity-80" aria-hidden="true">
          <span className="animate-confetti h-2.5 w-2.5 rounded-sm bg-[var(--primary)]" />
          <span className="animate-confetti h-2.5 w-2.5 rounded-sm bg-[var(--pitch)]" style={{ animationDelay: '150ms' }} />
          <span className="animate-confetti h-2.5 w-2.5 rounded-sm bg-[var(--six)]" style={{ animationDelay: '300ms' }} />
          <span className="animate-confetti h-2.5 w-2.5 rounded-sm bg-[var(--wicket)]" style={{ animationDelay: '450ms' }} />
        </div>

        <div className="relative flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <svg viewBox="0 0 40 40" className="h-10 w-10 shrink-0" fill="none" aria-hidden="true">
              <path
                d="M12 8h16v10a8 8 0 0 1-16 0V8Zm-4 2h4v6H8a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2Zm20 0h4a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-4v-6Zm-10 16h4v5h5v3H13v-3h5v-5Z"
                fill="#1F2937"
              />
            </svg>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider">Match Result</p>
              <h2 className="text-xl font-extrabold leading-tight">{event.title}</h2>
              <p className="mt-0.5 text-sm font-semibold">{event.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss match result"
            className="min-h-[36px] shrink-0 rounded-lg border border-[#1F2937]/30 bg-white/80 px-3 py-1 text-xs font-bold text-[#1F2937] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
