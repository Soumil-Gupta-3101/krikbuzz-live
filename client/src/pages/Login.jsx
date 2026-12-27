import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../lib/auth.jsx';

export function Login() {
  const { login, signup } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const errorId = 'auth-form-error';

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        await signup({ name, email, password });
      } else {
        await login({ email, password });
      }
      navigate('/match/demo');
    } catch (err) {
      setError(err?.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
      <p className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
        Match-Day Account
      </p>
      <h1 className="mt-1 text-2xl font-bold text-[var(--text)]">
        {mode === 'login' ? 'Log in to Krikbuzz Live' : 'Create a fan account'}
      </h1>
      <p className="mt-1 text-sm text-[var(--muted)]">
        {mode === 'login'
          ? 'Sign in to predict overs, chat, and ask questions.'
          : 'Sign up as a fan with your email and a password (8+ characters).'}
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        {mode === 'signup' && (
          <div>
            <label htmlFor="auth-name" className="block text-sm font-bold text-[var(--text)]">
              Name
            </label>
            <input
              id="auth-name"
              type="text"
              required
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-describedby={error ? errorId : undefined}
              className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-base text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
            />
          </div>
        )}

        <div>
          <label htmlFor="auth-email" className="block text-sm font-bold text-[var(--text)]">
            Email
          </label>
          <input
            id="auth-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-describedby={error ? errorId : undefined}
            className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-base text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
          />
        </div>

        <div>
          <label htmlFor="auth-password" className="block text-sm font-bold text-[var(--text)]">
            Password
          </label>
          <input
            id="auth-password"
            type="password"
            required
            minLength={mode === 'signup' ? 8 : 1}
            maxLength={72}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby={error ? errorId : undefined}
            className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-base text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
          />
        </div>

        {error && (
          <p id={errorId} role="alert" className="text-sm font-medium text-[var(--wicket)]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="min-h-[44px] w-full rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
        >
          {submitting
            ? 'Please wait…'
            : mode === 'login'
              ? 'Log in'
              : 'Create account'}
        </button>
      </form>

      <div className="mt-4 border-t border-[var(--border)] pt-4 text-center text-sm text-[var(--muted)]">
        {mode === 'login' ? (
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError('');
            }}
            className="font-semibold text-[var(--primary)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
          >
            Need an account? Sign up
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className="font-semibold text-[var(--primary)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
          >
            Already have an account? Log in
          </button>
        )}
      </div>
    </div>
  );
}
