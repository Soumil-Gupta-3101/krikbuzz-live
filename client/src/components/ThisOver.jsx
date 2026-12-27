/**
 * Return badge label and light broadcast colour classes for a ball circle.
 * @param {any} ball
 */
function getCircleStyle(ball) {
  if (ball.wicket || ball.wicketType) {
    return { label: 'W', cls: 'bg-[var(--wicket)] text-white border-[var(--wicket)]' };
  }
  if (ball.extraType === 'wide') {
    return {
      label: ball.extras > 1 ? `${ball.extras}Wd` : 'Wd',
      cls: 'bg-[var(--warning)] text-white border-[var(--warning)]',
    };
  }
  if (ball.extraType === 'noball') {
    return {
      label: ball.runsBat > 0 ? `${ball.runsBat}Nb` : 'Nb',
      cls: 'bg-[var(--warning)] text-white border-[var(--warning)]',
    };
  }
  if (ball.runsBat === 6) {
    return { label: '6', cls: 'bg-[var(--six)] text-white border-[var(--six)]' };
  }
  if (ball.runsBat === 4) {
    return { label: '4', cls: 'bg-[var(--pitch)] text-white border-[var(--pitch)]' };
  }
  if (ball.extraType === 'bye' || ball.extraType === 'legbye') {
    return {
      label: `${ball.extras}${ball.extraType === 'bye' ? 'B' : 'Lb'}`,
      cls: 'bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)]',
    };
  }
  return {
    label: String(ball.runsBat),
    cls: 'bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)]',
  };
}

/**
 * "This Over" row of coloured ball circles for the active over.
 * @param {{ balls: Array<any>, innings: number }} props
 */
export function ThisOver({ balls = [], innings = 1 }) {
  const newest = balls[0];
  const currentLoop = newest?.loop ?? newest?.loopNo ?? 1;
  const currentInnings = newest?.innings ?? innings;
  const currentOver = newest ? (newest.over ?? newest.overNo) : 1;

  const overBalls = balls
    .filter(
      (b) =>
        (b.loop ?? b.loopNo ?? 1) === currentLoop &&
        b.innings === currentInnings &&
        (b.over ?? b.overNo) === currentOver,
    )
    .slice()
    .sort((a, b) => a.seq - b.seq);

  const overRuns = overBalls.reduce((sum, b) => sum + b.runsBat + b.extras, 0);

  return (
    <section
      aria-label="This over"
      className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
          This Over · Over {currentOver}
        </h2>
        <span className="tabular-nums text-xs font-bold text-[var(--text)]">
          {overRuns} run{overRuns === 1 ? '' : 's'}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {overBalls.length === 0 ? (
          <span className="text-xs text-[var(--muted)]">Waiting for first ball of the over</span>
        ) : (
          overBalls.map((b, idx) => {
            const { label, cls } = getCircleStyle(b);
            const isNewest = idx === overBalls.length - 1;
            return (
              <span
                key={b.seq}
                className={`tabular-nums inline-flex h-9 min-w-[2.25rem] items-center justify-center rounded-full border px-2 text-xs font-extrabold ${cls} ${
                  isNewest ? 'animate-ball-pop' : ''
                }`}
              >
                {label}
              </span>
            );
          })
        )}
      </div>
    </section>
  );
}
