import { BrowserRouter, Link, Route, Routes } from 'react-router';
import { AuthProvider, useAuth } from './lib/auth.jsx';
import { Matches } from './pages/Matches.jsx';
import { Match } from './pages/Match.jsx';
import { Login } from './pages/Login.jsx';

function Header() {
  const { user, logout } = useAuth();

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3.5">
      <Link
        to="/"
        className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
      >
        <span
          className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--primary)] text-xs font-extrabold text-white"
          aria-hidden="true"
        >
          KB
        </span>
        Krikbuzz Live
      </Link>

      <nav className="flex items-center gap-2.5 text-sm">
        {user ? (
          <>
            <span className="text-[var(--muted)]">
              <strong className="text-[var(--text)]">{user.name}</strong>
              {user.role === 'admin' && (
                <span className="ml-1.5 rounded bg-[var(--gold)] px-1.5 py-0.5 text-xs font-bold text-[#1F2937]">
                  Admin
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={logout}
              className="min-h-[36px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--text)] hover:border-[var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
            >
              Log out
            </button>
          </>
        ) : (
          <Link
            to="/login"
            className="inline-flex min-h-[36px] items-center rounded-lg bg-[var(--primary)] px-3.5 py-1.5 text-xs font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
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
        <div className="min-h-screen px-4 py-4 pb-24 md:px-6 md:py-6 md:pb-8">
          <div className="mx-auto max-w-[1140px] space-y-5">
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
