import { EmptyState } from './States.jsx';

/**
 * Top-3 podium + semantic leaderboard table highlighting the signed-in user.
 * @param {{
 *   leaderboard: Array<{ rank: number, userId: string, name: string, points: number, correct: number, total: number }>,
 *   currentUserId?: string | null,
 * }} props
 */
export function Leaderboard({ leaderboard = [], currentUserId = null }) {
  if (leaderboard.length === 0) {
    return <EmptyState message="No predictions scored yet" />;
  }

  const topThree = leaderboard.slice(0, 3);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[var(--text)]">Matchday Podium</h3>
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
            Top 3
          </span>
        </div>
        <div className="mt-3 space-y-2">
          {topThree.map((row) => {
            const isFirst = row.rank === 1;
            const isSelf = currentUserId && row.userId === currentUserId;
            return (
              <div
                key={row.userId}
                className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                  isFirst
                    ? 'border-[#1F2937]/20 bg-[var(--gold)] text-[#1F2937]'
                    : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`tabular-nums inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                      isFirst ? 'bg-[#1F2937] text-[var(--gold)]' : 'bg-[var(--surface)] text-[var(--text)]'
                    }`}
                  >
                    #{row.rank}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">
                      {row.name}
                      {isSelf && <span className="ml-1.5 text-xs">(You)</span>}
                    </p>
                    <p className={`text-xs ${isFirst ? 'text-[#1F2937]/80' : 'text-[var(--muted)]'}`}>
                      {row.correct} exact / {row.total} scored
                    </p>
                  </div>
                </div>
                <span className="tabular-nums shrink-0 text-sm font-extrabold">
                  {row.points} pts
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {leaderboard.length > 3 && (
        <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border)] bg-[var(--surface-2)] text-xs uppercase text-[var(--muted)]">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Rank
                </th>
                <th scope="col" className="px-4 py-3">
                  Fan
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Points
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]/70">
              {leaderboard.slice(3).map((row) => {
                const isSelf = currentUserId && row.userId === currentUserId;
                return (
                  <tr
                    key={row.userId}
                    className={isSelf ? 'bg-[var(--primary)]/10 font-semibold' : undefined}
                  >
                    <td className="tabular-nums px-4 py-3 text-[var(--muted)]">#{row.rank}</td>
                    <td className="px-4 py-3 text-[var(--text)]">
                      {row.name}
                      {isSelf && (
                        <span className="ml-2 text-xs font-bold text-[var(--primary)]">(You)</span>
                      )}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-bold text-[var(--text)]">
                      {row.points}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
