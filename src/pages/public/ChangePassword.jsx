import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { changeOwnPassword } from '../../services/accounts';
import { friendlyError } from '../../services/helpers';
import { useAuth, homePathFor } from '../../context/AuthContext';
import { logAction } from '../../services/log';

export default function ChangePassword() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const forced = profile?.mustChangePassword;

  const submit = async (e) => {
    e.preventDefault();
    if (next.length < 6) return setError('New password must be at least 6 characters.');
    if (next !== confirm) return setError('New passwords do not match.');
    if (next === current) return setError('Choose a password different from the temporary one.');
    setBusy(true);
    setError('');
    try {
      await changeOwnPassword(current, next);
      await logAction(profile, 'Changed password');
      navigate(homePathFor(profile), { replace: true });
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <h1>{forced ? 'Welcome! Set your own password' : 'Change password'}</h1>
      <p className="sub">
        {forced
          ? 'You logged in with a temporary password. Please choose your own password to continue.'
          : 'Enter your current password and choose a new one.'}
      </p>
      <form className="card" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="current">{forced ? 'Temporary password' : 'Current password'}</label>
          <input id="current" type="password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="next">New password</label>
          <input id="next" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          <p className="help">At least 6 characters.</p>
        </div>
        <div className="field">
          <label htmlFor="confirm">Confirm new password</label>
          <input id="confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {error && <div className="alert alert-error">{error}</div>}
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Saving…' : 'Save password'}
        </button>
      </form>
    </div>
  );
}
