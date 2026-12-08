import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { loginWithUsername } from '../../services/accounts';
import { friendlyError } from '../../services/helpers';
import { useAuth, homePathFor } from '../../context/AuthContext';

export default function Login() {
  const { profile, setupDone } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  if (profile) return <Navigate to={homePathFor(profile)} replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Please enter your username and password.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const p = await loginWithUsername(username, password);
      if (p.mustChangePassword) navigate('/change-password', { replace: true });
      else navigate(location.state?.from || homePathFor(p), { replace: true });
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <h1>Log in</h1>
      <p className="sub">One login page for administrators, judges and presenters.</p>
      <form className="card" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="username">Username</label>
          <input
            id="username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. musa.judge"
          />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {error && <div className="alert alert-error">{error}</div>}
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>
        <p className="small" style={{ textAlign: 'center', marginTop: 14 }}>
          <button type="button" className="link-btn" onClick={() => setShowHelp((s) => !s)}>
            Forgot password?
          </button>
        </p>
        {showHelp && (
          <div className="alert alert-info small">
            Please contact the event administrator. They can give you new login details on the spot. You will set your
            own password the next time you log in.
          </div>
        )}
      </form>
      {setupDone ? (
        <p style={{ textAlign: 'center' }}>
          Presenting a pitch? <Link to="/register">Create a presenter account</Link>
        </p>
      ) : (
        <p style={{ textAlign: 'center' }}>
          First time here? <Link to="/setup">Set up the system</Link>
        </p>
      )}
    </div>
  );
}
