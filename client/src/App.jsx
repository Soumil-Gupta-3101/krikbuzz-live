import { BrowserRouter, Link, Route, Routes } from 'react-router';
import { Matches } from './pages/Matches.jsx';
import { Match } from './pages/Match.jsx';

export function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen px-4 py-4 md:px-6 md:py-6">
        <div className="mx-auto max-w-[1100px] space-y-6">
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
          </header>

          <main>
            <Routes>
              <Route path="/" element={<Matches />} />
              <Route path="/match/:id" element={<Match />} />
              <Route path="*" element={<Matches />} />
            </Routes>
          </main>
        </div>
      </div>
    </BrowserRouter>
  );
}
