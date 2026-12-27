import { BrowserRouter, Link, Route, Routes } from 'react-router';
import { AuthProvider, useAuth } from './lib/auth.jsx';
import { Matches } from './pages/Matches.jsx';
import { Match } from './pages/Match.jsx';
import { Login } from './pages/Login.jsx';

function Header() {
  const { user, logout } = useAuth();

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
      <Link
        to="/"
        className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--secondary)]"
      >
        <span
          className="inline-block h-3 w-3 rounded-full bg-[var(--primary)]"
          aria-hidden="true"
        />
        Krikbuzz Live
      </Link>

      <nav className="flex items-center gap-3 text-sm">
        {user ? (
          <>
            <span className="text-[var(--muted)]">
              <strong className="text-[var(--text)]">{user.name}</strong>
              {user.role === 'admin' && (
                <span className="ml-1.5 rounded bg-[var(--accent)]/20 px-1.5 py-0.5 text-xs font-semibold text-[var(--accent)]">
                  Admin
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={logout}
              className="min-h-[36px] rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--secondary)]"
            >
              Log out
            </button>
          </>
        ) : (
          <Link
            to="/login"
            className="inline-flex min-h-[36px] items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--secondary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--secondary)]"
          >
            Log in
          </Link>
        )}
      </nav>
    </header>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="min-h-screen px-4 py-4 md:px-6 md:py-6">
          <div className="mx-auto max-w-[1100px] space-y-6">
            <Header />
            <main>
              <Routes>
                <Route path="/" element={<Matches />} />
                <Route path="/match/:id" element={<Match />} />
                <Route path="/login" element={<Login />} />
                <Route path="*" element={<Matches />} />
              </Routes>
            </main>
          </div>
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}
