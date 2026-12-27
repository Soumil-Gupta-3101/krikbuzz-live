import { useState } from 'react';
import { Link } from 'react-router';
import { EmptyState } from './States.jsx';

function getInitials(name) {
  return String(name || 'F')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

/**
 * Realtime fan chat panel with avatar initials and text-only bubbles.
 * @param {{
 *   messages: Array<{ id: number, userId: string, userName: string, text: string, createdAt: string }>,
 *   isSignedIn: boolean,
 *   currentUserId?: string | null,
 *   onSend: (text: string) => Promise<void>,
 * }} props
 */
export function Chat({ messages = [], isSignedIn, currentUserId = null, onSend }) {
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
      setError(err?.message || 'Unable to send message');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
        {messages.length === 0 ? (
          <EmptyState message="No messages yet" />
        ) : (
          messages.map((m) => {
            const isSelf = currentUserId && m.userId === currentUserId;
            return (
              <div key={m.id} className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                    isSelf
                      ? 'bg-[var(--primary)] text-white'
                      : 'bg-[var(--surface-2)] text-[var(--text)] border border-[var(--border)]'
                  }`}
                >
                  {getInitials(m.userName)}
                </span>
                <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm">
                  <p className="text-xs font-bold text-[var(--primary)]">{m.userName}</p>
                  <p className="mt-0.5 break-words text-[var(--text)]">{m.text}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {!isSignedIn ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-sm text-[var(--muted)]">
          <Link to="/login" className="font-bold text-[var(--primary)] hover:underline">
            Log in to take part
          </Link>{' '}
          in fan chat.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-2" noValidate>
          <div className="flex items-center justify-between text-xs text-[var(--muted)]">
            <label htmlFor="chat-input" className="font-bold text-[var(--text)]">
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
              className={`min-w-0 flex-1 rounded-xl border bg-[var(--surface-2)] px-3 py-2 text-base text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] ${
                error ? 'border-[var(--wicket)]' : 'border-[var(--border)]'
              }`}
            />
            <button
              type="submit"
              disabled={submitting || text.trim().length === 0}
              className="min-h-[44px] shrink-0 rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-bold text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
            >
              {submitting ? 'Sending…' : 'Send'}
            </button>
          </div>

          {error && (
            <p id={errorId} role="alert" className="text-sm font-medium text-[var(--wicket)]">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
