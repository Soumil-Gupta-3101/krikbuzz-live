import { useEffect, useRef, useState } from 'react';

/**
 * Determine chip label and style for a delivery outcome (text + colour, never colour alone).
 * @param {any} ball
 */
function getOutcomeBadge(ball) {
  if (ball.wicket || ball.wicketType) {
    return {
      label: 'W',
      className: 'bg-[var(--wicket)] text-white border-[var(--wicket)]',
      accentText: 'text-[var(--wicket)]',
    };
  }
  if (ball.extraType === 'wide') {
    return {
      label: ball.extras > 1 ? `${ball.extras}Wd` : 'Wd',
      className: 'bg-[var(--warning)] text-white border-[var(--warning)]',
      accentText: 'text-[var(--warning)]',
    };
  }
  if (ball.extraType === 'noball') {
    return {
      label: ball.runsBat > 0 ? `${ball.runsBat}Nb` : 'Nb',
      className: 'bg-[var(--warning)] text-white border-[var(--warning)]',
      accentText: 'text-[var(--warning)]',
    };
  }
  if (ball.extraType === 'bye') {
    return {
      label: `${ball.extras}B`,
      className: 'bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)]',
      accentText: 'text-[var(--text)]',
    };
  }
  if (ball.extraType === 'legbye') {
    return {
      label: `${ball.extras}Lb`,
      className: 'bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)]',
      accentText: 'text-[var(--text)]',
    };
  }
  if (ball.runsBat === 6) {
    return {
      label: '6',
      className: 'bg-[var(--six)] text-white border-[var(--six)]',
      accentText: 'text-[var(--six)]',
    };
  }
  if (ball.runsBat === 4) {
    return {
      label: '4',
      className: 'bg-[var(--pitch)] text-white border-[var(--pitch)]',
      accentText: 'text-[var(--pitch)]',
    };
  }
  return {
    label: String(ball.runsBat),
    className: 'bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)]',
    accentText: 'text-[var(--text)]',
  };
}

/**
 * Ball-by-ball commentary timeline (newest first, capped at 100 items, preserves scroll position).
 * @param {{ balls: Array<any>, emptyState?: import('react').ReactNode }} props
 */
export function BallFeed({ balls, emptyState = null }) {
  const [hasNewWhileScrolled, setHasNewWhileScrolled] = useState(false);
  const prevTopSeqRef = useRef(null);

  const visibleBalls = balls.slice(0, 100);
  const topSeq = visibleBalls[0]?.seq ?? null;

  useEffect(() => {
    if (topSeq !== null && prevTopSeqRef.current !== null && topSeq !== prevTopSeqRef.current) {
      if (window.scrollY > 180) {
        setHasNewWhileScrolled(true);
      }
    }
    prevTopSeqRef.current = topSeq;
  }, [topSeq]);

  function jumpToLatest() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setHasNewWhileScrolled(false);
  }

  return (
    <section
      aria-label="Ball by ball commentary"
      className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
        <h2 className="text-base font-bold text-[var(--text)]">Ball-by-Ball Commentary</h2>
        <div className="flex items-center gap-2">
          {hasNewWhileScrolled && (
            <button
              type="button"
              onClick={jumpToLatest}
              className="min-h-[34px] rounded-lg bg-[var(--primary)] px-3 py-1 text-xs font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
            >
              New balls ↑
            </button>
          )}
          <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
            Live Feed
          </span>
        </div>
      </div>

      {visibleBalls.length === 0 ? (
        <div className="pt-4">
          {emptyState ?? (
            <p className="py-6 text-center text-sm text-[var(--muted)]">
              Waiting for the first ball
            </p>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border)]/70">
          {visibleBalls.map((b) => {
            const badge = getOutcomeBadge(b);
            const overLabel = `${(b.over ?? b.overNo) - 1}.${b.ball ?? b.ballNo}`;
            const bowlerName = typeof b.bowler === 'string' ? b.bowler : b.bowler?.name;
            return (
              <li key={b.seq} className="flex items-start gap-3 py-3.5 first:pt-3.5 last:pb-1">
                <div className="flex w-11 shrink-0 flex-col items-center gap-1 pt-0.5">
                  <span className="tabular-nums text-xs font-bold text-[var(--muted)]">
                    {overLabel}
                  </span>
                  <span
                    className={`tabular-nums inline-flex h-7 min-w-[2.1rem] items-center justify-center rounded-full border px-1.5 text-xs font-extrabold ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-bold ${badge.accentText}`}>
                    {bowlerName} to {b.striker}
                  </p>
                  {b.commentary && (
                    <p className="mt-1 text-sm leading-relaxed text-[var(--text)]">
                      {b.commentary}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
