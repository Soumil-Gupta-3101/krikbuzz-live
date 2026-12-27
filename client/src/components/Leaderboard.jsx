import { EmptyState } from './States.jsx';

/**
 * Semantic leaderboard table highlighting the signed-in user's row.
 * @param {{
 *   leaderboard: Array<{ rank: number, userId: string, name: string, points: number, correct: number, total: number }>,
 *   currentUserId?: string | null,
 * }} props
 */
export function Leaderboard({ leaderboard = [], currentUserId = null }) {
  if (leaderboard.length === 0) {
    return <EmptyState message="No predictions scored yet" />;
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]">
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
        <tbody className="divide-y divide-[var(--border)]/60">
          {leaderboard.map((row) => {
            const isSelf = currentUserId && row.userId === currentUserId;
            return (
              <tr
                key={row.userId}
                className={isSelf ? 'bg-[var(--primary)]/10 font-semibold' : undefined}
              >
                <td
                  className={`tabular-nums px-4 py-3 ${
                    row.rank === 1 ? 'font-bold text-[var(--accent)]' : 'text-[var(--muted)]'
                  }`}
                >
                  #{row.rank}
                </td>
                <td className="px-4 py-3 text-[var(--text)]">
                  {row.name}
                  {isSelf && (
                    <span className="ml-2 text-xs font-semibold text-[var(--success)]">(You)</span>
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
  );
}
