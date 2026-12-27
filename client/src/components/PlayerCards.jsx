/**
 * Striker, Non-Striker, and active Bowler broadcast cards.
 * @param {{
 *   batters: Array<{ name: string, runs: number, balls: number, fours?: number, sixes?: number, strikeRate?: number, onStrike?: boolean }>,
 *   bowler: { name: string, overs: string, maidens?: number, runs: number, wickets: number, economy?: number } | null,
 * }} props
 */
export function PlayerCards({ batters = [], bowler }) {
  return (
    <section aria-label="Batters and bowler" className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
          <span>Batters</span>
          <span>R (B) · SR</span>
        </div>
        <div className="mt-2.5 divide-y divide-[var(--border)]/70">
          {batters.map((b, idx) => {
            const isStriker = b.onStrike ?? idx === 0;
            const sr =
              typeof b.strikeRate === 'number'
                ? b.strikeRate.toFixed(1)
                : b.balls > 0
                  ? ((b.runs / b.balls) * 100).toFixed(1)
                  : '0.0';
            return (
              <div key={b.name} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-[var(--text)]">
                      {b.name}
                    </span>
                    {isStriker && (
                      <span className="shrink-0 rounded bg-[var(--primary)] px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-white">
                        On Strike
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 tabular-nums text-xs text-[var(--muted)]">
                    {b.fours ?? 0}×4 · {b.sixes ?? 0}×6
                  </p>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <p className="text-sm font-extrabold text-[var(--text)]">
                    {b.runs} <span className="font-normal text-[var(--muted)]">({b.balls})</span>
                  </p>
                  <p className="text-xs text-[var(--muted)]">SR {sr}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {bowler && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
            <span>Current Bowler</span>
            <span>O-M-R-W</span>
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-[var(--text)]">{bowler.name}</p>
              <p className="mt-0.5 tabular-nums text-xs text-[var(--muted)]">
                Economy {typeof bowler.economy === 'number' ? bowler.economy.toFixed(2) : '0.00'}
              </p>
            </div>
            <p className="shrink-0 tabular-nums text-lg font-extrabold text-[var(--text)]">
              {bowler.overs}-{bowler.maidens ?? 0}-{bowler.runs}-
              <span className="text-[var(--wicket)]">{bowler.wickets}</span>
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
