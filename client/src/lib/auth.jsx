import { createContext, useCallback, useContext, useState } from 'react';
import * as api from './api.js';

const STORAGE_KEY = 'krikbuzz_auth';

function readStoredAuth() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { token: null, user: null };
    const parsed = JSON.parse(raw);
    if (parsed?.token && parsed?.user) {
      return { token: parsed.token, user: parsed.user };
    }
  } catch {
    // ignore storage errors
  }
  return { token: null, user: null };
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(readStoredAuth);

  const persist = useCallback((next) => {
    setAuth(next);
    try {
      if (next.token && next.user) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const login = useCallback(
    async (credentials) => {
      const data = await api.login(credentials);
      persist({ token: data.token, user: data.user });
      return data.user;
    },
    [persist],
  );

  const signup = useCallback(
    async (payload) => {
      const data = await api.signup(payload);
      persist({ token: data.token, user: data.user });
      return data.user;
    },
    [persist],
  );

  const logout = useCallback(() => {
    persist({ token: null, user: null });
  }, [persist]);

  return (
    <AuthContext.Provider value={{ ...auth, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
