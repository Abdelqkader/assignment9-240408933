import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as authApi from './api/auth.js';
import { setAuthToken, setUnauthorizedHandler } from './api/request.js';

// localStorage key. Only { token, user } is stored there - never the password.
const STORAGE_KEY = 'readingList.session';

const AuthContext = createContext(null);

// Reads the saved session once, when the app starts (also after a page reload).
function loadSession() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && typeof saved.token === 'string' && saved.user && typeof saved.user.email === 'string') {
      return { token: saved.token, user: saved.user };
    }
  } catch {
    // Broken JSON in localStorage: start without a session.
  }
  return null;
}

export function AuthProvider({ children }) {
  // The initializer runs during the very first render, before any child's effect,
  // so the request helper already has the token for the first request of a reloaded page.
  const [session, setSession] = useState(() => {
    const saved = loadSession();
    setAuthToken(saved ? saved.token : null);
    return saved;
  });
  // A short message for the login page, for example after the session expired.
  const [notice, setNotice] = useState('');

  // Every change of the session goes through here: state, request helper and localStorage.
  const saveSession = useCallback((next) => {
    setAuthToken(next ? next.token : null);
    if (next) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: next.token, user: next.user }));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
    setSession(next);
  }, []);

  const login = useCallback(
    async (email, password) => {
      const { token, user } = await authApi.login(email, password); // throws with the server's message
      setNotice('');
      saveSession({ token, user });
      return user;
    },
    [saveSession],
  );

  // Creates the account, then logs in with the same credentials.
  const register = useCallback(
    async (email, password) => {
      await authApi.register(email, password);
      return login(email, password);
    },
    [login],
  );

  const logout = useCallback(
    (message = '') => {
      setNotice(message);
      saveSession(null);
    },
    [saveSession],
  );

  // The API answered 401 to a request that carried our token: the session is over.
  // Clearing it makes ProtectedRoute send the user to the login page.
  useEffect(() => {
    setUnauthorizedHandler(() => logout('Your session has expired. Please log in again.'));
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  // After a reload, ask the server who the token belongs to: the role may have changed,
  // and an expired token is noticed at once (the 401 handler above logs out).
  const token = session ? session.token : null;
  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    authApi
      .getMe(controller.signal)
      .then((user) => {
        setSession((prev) => {
          if (!prev || prev.token !== token) return prev;
          const next = { token, user };
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          return next;
        });
      })
      .catch(() => {
        // AbortError, or a 401 that the handler already dealt with.
      });
    return () => controller.abort();
  }, [token]);

  const value = useMemo(
    () => ({
      user: session ? session.user : null,
      token,
      notice,
      login,
      register,
      logout,
    }),
    [session, token, notice, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return context;
}
