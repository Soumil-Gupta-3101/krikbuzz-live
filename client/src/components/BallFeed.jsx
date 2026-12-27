import { useEffect, useRef, useState } from 'react';

/**
 * Determine chip label and style for a delivery outcome (text + colour, never colour alone).
 * @param {any} ball
 */
function getOutcomeBadge(ball) {
  if (ball.wicket || ball.wicketType) {
    return {
      label: 'W',
      className: 'bg-[var(--error)]/20 text-[var(--error)] border-[var(--error)]/40',
    };
  }
  if (ball.extraType === 'wide') {
    return {
      label: ball.extras > 1 ? `${ball.extras}Wd` : 'Wd',
      className: 'bg-[var(--warning)]/20 text-[var(--warning)] border-[var(--warning)]/40',
    };
  }
  if (ball.extraType === 'noball') {
    return {
      label: ball.runsBat > 0 ? `${ball.runsBat}+Nb` : 'Nb',
      className: 'bg-[var(--warning)]/20 text-[var(--warning)] border-[var(--warning)]/40',
    };
  }
  if (ball.extraType === 'bye') {
    return {
      label: `${ball.extras}B`,
      className: 'bg-[var(--surface-2)] text-[var(--muted)] border-[var(--border)]',
    };
  }
  if (ball.extraType === 'legbye') {
    return {
      label: `${ball.extras}Lb`,
      className: 'bg-[var(--surface-2)] text-[var(--muted)] border-[var(--border)]',
    };
  }
  if (ball.runsBat === 6) {
    return {
      label: '6',
      className: 'bg-[var(--accent)]/20 text-[var(--accent)] border-[var(--accent)]/50',
    };
  }
  if (ball.runsBat === 4) {
    return {
      label: '4',
      className: 'bg-[var(--secondary)]/20 text-[var(--secondary)] border-[var(--secondary)]/50',
    };
  }
  return {
    label: String(ball.runsBat),
    className: 'bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)]',
  };
}

/**
 * Ball-by-ball feed (newest first, capped at 100 items, preserves scroll position).
 * @param {{ balls: Array<any>, emptyState?: import('react').ReactNode }} props
 */
export function BallFeed({ balls, emptyState = null }) {
  const listRef = useRef(null);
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
    <section aria-label="Ball by ball feed" className="space-y-3" ref={listRef}>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-[var(--text)]">Ball-by-Ball</h2>
        {hasNewWhileScrolled && (
          <button
            type="button"
            onClick={jumpToLatest}
            className="min-h-[36px] rounded-lg bg-[var(--primary)] px-3 py-1 text-xs font-semibold text-[var(--primary-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--secondary)]"
          >
            New balls ↑
          </button>
        )}
      </div>

      {visibleBalls.length === 0 ? (
        emptyState ?? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-sm text-[var(--muted)]">
            Waiting for the first ball
          </div>
        )
      ) : (
        <ul className="space-y-2">
          {visibleBalls.map((b) => {
            const badge = getOutcomeBadge(b);
            const overLabel = `${(b.over ?? b.overNo) - 1}.${b.ball ?? b.ballNo}`;
            return (
              <li
                key={b.seq}
                className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3"
              >
                <span className="tabular-nums w-10 shrink-0 pt-1 text-xs font-semibold text-[var(--muted)]">
                  {overLabel}
                </span>
                <span
                  className={`tabular-nums inline-flex h-7 min-w-[2.25rem] shrink-0 items-center justify-center rounded-lg border px-1.5 text-xs font-bold ${badge.className}`}
                >
                  {badge.label}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[var(--text)]">
                    {typeof b.bowler === 'string' ? b.bowler : b.bowler?.name} to {b.striker}
                  </p>
                  {b.commentary && (
                    <p className="mt-0.5 text-sm text-[var(--muted)]">{b.commentary}</p>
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
