import { useState } from 'react';
import { Link } from 'react-router';
import { EmptyState } from './States.jsx';

/**
 * Realtime fan chat panel (renders text only, never HTML).
 * @param {{
 *   messages: Array<{ id: number, userId: string, userName: string, text: string, createdAt: string }>,
 *   isSignedIn: boolean,
 *   onSend: (text: string) => Promise<void>,
 * }} props
 */
export function Chat({ messages = [], isSignedIn, onSend }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const errorId = 'chat-input-error';

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    setError('');
    setSubmitting(true);
    try {
      await onSend(trimmed);
      setText('');
    } catch (err) {
      // Keep typed input in the box on moderation or rate-limit rejection.
      setError(err?.message || 'Unable to send message');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
        {messages.length === 0 ? (
          <EmptyState message="No messages yet" />
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className="rounded-lg border border-[var(--border)]/60 bg-[var(--surface-2)] px-3 py-2 text-sm"
            >
              <p className="text-xs font-bold text-[var(--secondary)]">{m.userName}</p>
              <p className="mt-0.5 break-words text-[var(--text)]">{m.text}</p>
            </div>
          ))
        )}
      </div>

      {!isSignedIn ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3 text-sm text-[var(--muted)]">
          <Link to="/login" className="font-semibold text-[var(--secondary)] hover:underline">
            Log in to take part
          </Link>{' '}
          in fan chat.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-2" noValidate>
          <div className="flex items-center justify-between text-xs text-[var(--muted)]">
            <label htmlFor="chat-input" className="font-semibold text-[var(--text)]">
              Fan Chat
            </label>
            <span className="tabular-nums">{text.length}/280</span>
          </div>

          <div className="flex gap-2">
            <input
              id="chat-input"
              type="text"
              maxLength={280}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Say something about the match…"
              aria-describedby={error ? errorId : undefined}
              className={`min-w-0 flex-1 rounded-lg border bg-[var(--surface-2)] px-3 py-2 text-base text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--secondary)] ${
                error ? 'border-[var(--error)]' : 'border-[var(--border)]'
              }`}
            />
            <button
              type="submit"
              disabled={submitting || text.trim().length === 0}
              className="min-h-[44px] shrink-0 rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-bold text-[var(--primary-text)] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--secondary)]"
            >
              {submitting ? 'Sending…' : 'Send'}
            </button>
          </div>

          {error && (
            <p id={errorId} role="alert" className="text-sm text-[var(--error)]">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
