/**
 * Dark stadium scoreboard card.
 * @param {{
 *   match: { id: string, title: string, teamA: string, teamB: string, status: string },
 *   score: { runs: number, wickets: number, overs: string, runRate: number, target: number | null },
 *   batters: Array<{ name: string, runs: number, balls: number, fours: number, sixes: number, out: boolean }>,
 *   bowler: { name: string, overs: string, runs: number, wickets: number } | null,
 * }} props
 */
export function Scoreboard({ match, score, batters = [], bowler }) {
  const runsNeeded =
    score?.target !== null && score?.target !== undefined
      ? Math.max(0, score.target - score.runs)
      : null;

  return (
    <section
      aria-label="Live scoreboard"
      className="sticky top-2 z-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-lg md:static md:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
          {match.teamA} vs {match.teamB}
        </p>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-2)] px-2.5 py-0.5 text-xs font-semibold text-[var(--success)]">
          <span className="h-2 w-2 rounded-full bg-[var(--primary)]" aria-hidden="true" />
          LIVE
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <span className="tabular-nums text-[40px] leading-[44px] font-extrabold text-[var(--text)]">
            {score.runs}/{score.wickets}
          </span>
          <span className="tabular-nums text-lg font-bold text-[var(--muted)]">
            ({score.overs} ov)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-sm text-[var(--muted)] tabular-nums">
          <span>
            CRR <strong className="text-[var(--text)]">{score.runRate.toFixed(2)}</strong>
          </span>
          {score.target !== null && score.target !== undefined && (
            <span>
              Target <strong className="text-[var(--accent)]">{score.target}</strong>
              {runsNeeded !== null && (
                <span className="ml-1.5 text-[var(--text)]">({runsNeeded} needed)</span>
              )}
            </span>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-3 border-t border-[var(--border)] pt-3 text-sm sm:grid-cols-2">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
            Batters
          </p>
          {batters.map((b, idx) => (
            <div key={b.name} className="flex items-center justify-between gap-2">
              <span className="truncate font-medium text-[var(--text)]">
                {b.name}
                {b.onStrike ?? idx === 0 ? '*' : ''}
              </span>
              <span className="tabular-nums text-[var(--muted)]">
                <strong className="text-[var(--text)]">{b.runs}</strong> ({b.balls})
                {typeof b.fours === 'number' && typeof b.sixes === 'number' && (
                  <span className="ml-2 text-xs">
                    {b.fours}×4 {b.sixes}×6
                  </span>
                )}
              </span>
            </div>
          ))}
        </div>

        {bowler && (
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              Bowler
            </p>
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-medium text-[var(--text)]">{bowler.name}</span>
              <span className="tabular-nums text-[var(--muted)]">
                {bowler.overs}-{bowler.maidens ?? 0}-{bowler.runs}-
                <strong className="text-[var(--text)]">{bowler.wickets}</strong>
                {typeof bowler.economy === 'number' && (
                  <span className="ml-2 text-xs">({bowler.economy.toFixed(2)})</span>
                )}
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
