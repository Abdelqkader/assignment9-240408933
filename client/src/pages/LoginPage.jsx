import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../AuthContext.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';

// One page with two modes: log in, or create an account.
export default function LoginPage() {
  const { token, notice, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // The page the visitor wanted before ProtectedRoute sent them here.
  const from = location.state && location.state.from ? location.state.from : { pathname: '/' };

  // Already logged in (for example the user opened /login by hand).
  if (token && !submitting) {
    return <Navigate to={from} replace />;
  }

  function switchMode() {
    setMode((m) => (m === 'login' ? 'register' : 'login'));
    setError(null);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(email, password);
      }
      // The password stays only in this component's state; it is cleared here
      // and never stored anywhere else.
      setPassword('');
      navigate(from, { replace: true });
    } catch (err) {
      setError(err); // the server's message: "Invalid email or password", 409, 400 ...
    } finally {
      setSubmitting(false);
    }
  }

  const isLogin = mode === 'login';

  return (
    <div className="app login-page">
      <header>
        <h1>Reading List</h1>
        <p>{isLogin ? 'Log in to see your books.' : 'Create an account. Every new account is a normal user.'}</p>
      </header>

      {notice && <p className="notice">{notice}</p>}

      <form className="login-form" onSubmit={handleSubmit}>
        <h2>{isLogin ? 'Log in' : 'Create an account'}</h2>

        <label>
          Email
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>

        <label>
          Password
          <input
            type="password"
            autoComplete={isLogin ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={isLogin ? undefined : 8}
            required
          />
        </label>
        {!isLogin && <small>At least 8 characters (at most 72 bytes).</small>}

        <ErrorMessage error={error} onClose={() => setError(null)} />

        <button type="submit" disabled={submitting}>
          {submitting ? 'Please wait…' : isLogin ? 'Log in' : 'Create account'}
        </button>

        <p className="switch">
          {isLogin ? 'No account yet?' : 'Already have an account?'}{' '}
          <button type="button" className="link" onClick={switchMode} disabled={submitting}>
            {isLogin ? 'Create one' : 'Log in'}
          </button>
        </p>
      </form>
    </div>
  );
}
