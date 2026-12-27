/**
 * Original SVG badge for a fictional team.
 * @param {{ name: string, variant: 'a' | 'b' }} props
 */
export function TeamBadge({ name, variant }) {
  const initials = name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const colors =
    variant === 'a'
      ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
      : 'bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)]';

  return (
    <span
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border text-xs font-extrabold tracking-tight sm:h-9 sm:w-9 ${colors}`}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

/**
 * Broadcast hero scoreboard (compact sticky on mobile, full card on desktop).
 * @param {{
 *   match: { id: string, title: string, teamA: string, teamB: string, status: string },
 *   score: { runs: number, wickets: number, overs: string, runRate: number, target: number | null },
 *   innings?: number,
 *   connectionStatus?: 'connected' | 'connecting' | 'reconnecting' | 'offline',
 * }} props
 */
export function Scoreboard({ match, score, innings = 1, connectionStatus = 'connected' }) {
  const hasTarget = score?.target !== null && score?.target !== undefined;
  const runsNeeded = hasTarget ? Math.max(0, score.target - score.runs) : null;
  const progressPct = hasTarget
    ? Math.min(100, Math.round((score.runs / Math.max(1, score.target)) * 100))
    : null;
  const battingTeam = innings === 2 ? match.teamB : match.teamA;

  const badge =
    connectionStatus === 'offline'
      ? {
          label: 'OFFLINE',
          wrap: 'bg-[var(--gold)]/30 text-[#1F2937]',
          dot: 'bg-[var(--warning)]',
        }
      : connectionStatus === 'reconnecting' || connectionStatus === 'connecting'
        ? {
            label: 'RECONNECTING',
            wrap: 'bg-[var(--gold)]/30 text-[#1F2937]',
            dot: 'bg-[var(--warning)]',
          }
        : {
            label: 'LIVE',
            wrap: 'bg-[var(--pitch)]/10 text-[var(--pitch)]',
            dot: 'bg-[var(--pitch)]',
          };

  return (
    <section
      aria-label="Live scoreboard"
      className="sticky top-2 z-20 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-sm sm:p-4 md:static md:p-6"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <TeamBadge name={match.teamA} variant={innings === 1 ? 'a' : 'b'} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-[var(--text)] sm:text-sm md:text-base">
              {match.teamA} <span className="font-normal text-[var(--muted)]">vs</span> {match.teamB}
            </p>
            <p className="truncate text-[11px] font-semibold text-[var(--primary)] sm:text-xs">
              Innings {innings} · {battingTeam} batting
            </p>
          </div>
          <TeamBadge name={match.teamB} variant={innings === 2 ? 'a' : 'b'} />
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-bold sm:px-2.5 sm:text-xs ${badge.wrap}`}
        >
          <span className={`h-2 w-2 rounded-full ${badge.dot}`} aria-hidden="true" />
          {badge.label}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
        <div
          key={`${score.runs}-${score.wickets}`}
          className="animate-score-pop flex min-w-0 items-baseline gap-2"
        >
          <span className="tabular-nums text-[clamp(1.75rem,7vw,2.75rem)] leading-tight font-extrabold text-[var(--text)]">
            {score.runs}/{score.wickets}
          </span>
          <span className="tabular-nums text-sm font-bold text-[var(--muted)] sm:text-base md:text-lg">
            ({score.overs} ov)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--muted)] tabular-nums md:text-sm">
          <span className="rounded-lg bg-[var(--surface-2)] px-2 py-1 text-[var(--text)]">
            CRR {score.runRate.toFixed(2)}
          </span>
          {hasTarget && (
            <span className="rounded-lg bg-[var(--surface-2)] px-2 py-1 text-[var(--text)]">
              Target <strong className="text-[var(--primary)]">{score.target}</strong>
            </span>
          )}
        </div>
      </div>

      {hasTarget && (
        <div className="mt-3 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-semibold">
            <span className="text-[var(--muted)]">
              Chase ({score.runs} / {score.target})
            </span>
            <span className="text-[var(--primary)] tabular-nums">
              {runsNeeded === 0 ? 'Target reached!' : `${runsNeeded} needed`}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
            <div
              className="h-full rounded-full bg-[var(--primary)] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}
    </section>
  );
}
