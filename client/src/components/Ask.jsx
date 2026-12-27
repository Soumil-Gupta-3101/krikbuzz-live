import { useState } from 'react';
import { Link } from 'react-router';

const EXAMPLE_QUESTIONS = [
  'Who is the top scorer?',
  'Who is the best bowler?',
  'What is the current run rate?',
];

/**
 * Ask the match Q&A panel.
 * @param {{
 *   isSignedIn: boolean,
 *   onAsk: (question: string) => Promise<{ answer: string }>,
 * }} props
 */
export function Ask({ isSignedIn, onAsk }) {
  const [question, setQuestion] = useState('');
  const [qaList, setQaList] = useState([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const errorId = 'ask-input-error';

  async function submitQuestion(text) {
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await onAsk(trimmed);
      setQaList((prev) => [{ id: Date.now(), question: trimmed, answer: res.answer }, ...prev].slice(0, 10));
      setQuestion('');
    } catch (err) {
      setError(err?.message || 'Unable to answer right now');
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    submitQuestion(question);
  }

  return (
    <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <div>
        <h3 className="text-base font-bold text-[var(--text)]">Ask the Match</h3>
        <p className="mt-0.5 text-xs text-[var(--muted)]">
          Factual answers computed from recorded ball-by-ball data.
        </p>
      </div>

      {!isSignedIn ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3 text-sm text-[var(--muted)]">
          <Link to="/login" className="font-semibold text-[var(--secondary)] hover:underline">
            Log in to take part
          </Link>{' '}
          in Ask the Match.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {EXAMPLE_QUESTIONS.map((ex) => (
              <button
                key={ex}
                type="button"
                disabled={submitting}
                onClick={() => submitQuestion(ex)}
                className="min-h-[36px] rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--secondary)] hover:border-[var(--secondary)] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--secondary)]"
              >
                {ex}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-2" noValidate>
            <div className="flex items-center justify-between text-xs text-[var(--muted)]">
              <label htmlFor="ask-input" className="font-semibold text-[var(--text)]">
                Your question
              </label>
              <span className="tabular-nums">{question.length}/200</span>
            </div>

            <div className="flex gap-2">
              <input
                id="ask-input"
                type="text"
                maxLength={200}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about score, batters, bowlers…"
                aria-describedby={error ? errorId : undefined}
                className={`min-w-0 flex-1 rounded-lg border bg-[var(--surface-2)] px-3 py-2 text-base text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--secondary)] ${
                  error ? 'border-[var(--error)]' : 'border-[var(--border)]'
                }`}
              />
              <button
                type="submit"
                disabled={submitting || question.trim().length === 0}
                className="min-h-[44px] shrink-0 rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-bold text-[var(--primary-text)] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--secondary)]"
              >
                {submitting ? 'Asking…' : 'Ask'}
              </button>
            </div>

            {error && (
              <p id={errorId} role="alert" className="text-sm text-[var(--error)]">
                {error}
              </p>
            )}
          </form>
        </>
      )}

      {qaList.length > 0 && (
        <div className="space-y-2">
          {qaList.map((item) => (
            <div
              key={item.id}
              className="rounded-lg border border-[var(--border)]/60 bg-[var(--surface-2)] p-3 text-sm"
            >
              <p className="text-xs font-semibold text-[var(--muted)]">{item.question}</p>
              <p className="mt-1 text-[var(--text)]">{item.answer}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
