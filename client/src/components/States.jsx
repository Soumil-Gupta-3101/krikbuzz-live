/**
 * Accessible loading skeleton block.
 * @param {{ rows?: number, heightClass?: string }} props
 */
export function LoadingState({ rows = 2, heightClass = 'h-28' }) {
  return (
    <div aria-busy="true" aria-label="Loading content" className="space-y-3">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className={`${heightClass} animate-pulse rounded-xl border border-[var(--border)] bg-[var(--surface)]`}
        />
      ))}
    </div>
  );
}

/**
 * Empty state card.
 * @param {{ message: string }} props
 */
export function EmptyState({ message }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-sm text-[var(--muted)]">
      {message}
    </div>
  );
}

/**
 * Error banner with Retry button (keeps last good data visible when rendered alongside it).
 * @param {{ message: string, onRetry?: () => void }} props
 */
export function ErrorState({ message, onRetry }) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-[var(--error)]/40 bg-[var(--surface)] p-4 text-sm"
    >
      <p className="text-[var(--error)]">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 min-h-[44px] rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2 font-semibold text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--secondary)]"
        >
          Retry
        </button>
      )}
    </div>
  );
}

/**
 * Amber offline / reconnecting banner.
 * @param {{ message?: string }} props
 */
export function OfflineBanner({ message = 'Reconnecting… Live feed stays visible and will catch up.' }) {
  return (
    <div
      role="status"
      className="rounded-lg border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-4 py-2 text-sm font-medium text-[var(--warning)]"
    >
      {message}
    </div>
  );
}
