import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { registerPresenter } from '../../services/accounts';
import { friendlyError } from '../../services/helpers';
import { useAuth, homePathFor } from '../../context/AuthContext';

export default function Register() {
  const { profile, setupDone } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', username: '', phone: '', password: '', confirm: '', consent: false });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (profile) return <Navigate to={homePathFor(profile)} replace />;
  if (!setupDone) return <Navigate to="/setup" replace />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Please enter your full name.';
    if (!/^[a-z0-9._]{3,30}$/.test(form.username.trim().toLowerCase()))
      e.username = '3–30 characters: small letters, numbers, dots or underscores.';
    if (form.password.length < 6) e.password = 'Password must be at least 6 characters.';
    if (form.password !== form.confirm) e.confirm = 'Passwords do not match.';
    if (!form.consent) e.consent = 'Please accept the privacy notice to continue.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    if (!validate()) return;
    setBusy(true);
    setError('');
    try {
      await registerPresenter(form);
      navigate('/presenter', { replace: true });
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <h1>Create a presenter account</h1>
      <p className="sub">For teams who want to submit a pitch. No email needed.</p>
      <form className="card" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="name">
            Full name <span className="req">*</span>
          </label>
          <input id="name" type="text" value={form.name} onChange={set('name')} />
          {errors.name && <p className="field-error">{errors.name}</p>}
        </div>
        <div className="field">
          <label htmlFor="username">
            Choose a username <span className="req">*</span>
          </label>
          <input
            id="username"
            type="text"
            autoCapitalize="none"
            value={form.username}
            onChange={set('username')}
            placeholder="e.g. yusuf.agrolink"
          />
          <p className="help">You will use this to log in.</p>
          {errors.username && <p className="field-error">{errors.username}</p>}
        </div>
        <div className="field">
          <label htmlFor="phone">Phone number (optional)</label>
          <input id="phone" type="tel" value={form.phone} onChange={set('phone')} placeholder="080..." />
        </div>
        <div className="form-row">
          <div className="field">
            <label htmlFor="password">
              Password <span className="req">*</span>
            </label>
            <input id="password" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} />
            {errors.password && <p className="field-error">{errors.password}</p>}
          </div>
          <div className="field">
            <label htmlFor="confirm">
              Confirm password <span className="req">*</span>
            </label>
            <input id="confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} />
            {errors.confirm && <p className="field-error">{errors.confirm}</p>}
          </div>
        </div>
        <div className="field">
          <label className="checkbox">
            <input type="checkbox" checked={form.consent} onChange={set('consent')} />
            <span style={{ fontWeight: 400 }}>
              I have read the{' '}
              <Link to="/privacy" target="_blank">
                privacy notice
              </Link>{' '}
              and agree that my pitch information can be stored and reviewed by the event judges.
            </span>
          </label>
          {errors.consent && <p className="field-error">{errors.consent}</p>}
        </div>
        {error && <div className="alert alert-error">{error}</div>}
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <p style={{ textAlign: 'center' }}>
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </div>
  );
}
