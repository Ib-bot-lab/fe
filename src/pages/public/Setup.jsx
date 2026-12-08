import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import Wizard from '../../components/Wizard';
import FileUpload from '../../components/FileUpload';
import Loading from '../../components/Loading';
import { useAuth } from '../../context/AuthContext';
import { registerFirstAdmin, validateUsername } from '../../services/accounts';
import { friendlyError } from '../../services/helpers';

export default function Setup() {
  const { setupDone, loading, profile } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState({
    orgName: 'KASITDA',
    logo: null,
    name: '',
    username: '',
    password: '',
    confirm: '',
  });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  if (loading) return <Loading />;
  if (setupDone && !done) return <Navigate to={profile ? '/admin' : '/login'} replace />;

  const set = (k) => (e) => setData({ ...data, [k]: e.target.value });

  if (done) {
    return (
      <div className="confirm-screen card">
        <div className="confirm-icon">🎉</div>
        <h1>Setup complete</h1>
        <p>You are the administrator. Would you like to create your first pitch competition now?</p>
        <div className="btn-row" style={{ justifyContent: 'center' }}>
          <button className="btn btn-primary btn-lg" onClick={() => navigate('/admin/events/new')}>
            Yes, create an event
          </button>
          <button className="btn btn-light btn-lg" onClick={() => navigate('/admin')}>
            Later
          </button>
        </div>
      </div>
    );
  }

  const steps = [
    {
      title: 'Welcome',
      render: () => (
        <>
          <h2>Welcome to Pitching Evaluator 👋</h2>
          <p>This short setup takes about one minute. You will:</p>
          <ol>
            <li>Enter your organisation's name and logo.</li>
            <li>Create the administrator account (that's you).</li>
          </ol>
          <p className="muted">After this, you can create your first pitch competition.</p>
        </>
      ),
    },
    {
      title: 'Organisation',
      validate: () => (!data.orgName.trim() ? 'Please enter the organisation name.' : null),
      render: () => (
        <>
          <h2>Your organisation</h2>
          <div className="field">
            <label htmlFor="org">
              Organisation name <span className="req">*</span>
            </label>
            <input id="org" type="text" value={data.orgName} onChange={set('orgName')} />
          </div>
          <FileUpload
            label="Logo (optional)"
            accept="image/*"
            folder="pitching-evaluator/branding"
            value={data.logo}
            onChange={(logo) => setData({ ...data, logo })}
          />
        </>
      ),
    },
    {
      title: 'Admin account',
      validate: () => {
        if (!data.name.trim()) return 'Please enter your full name.';
        const u = validateUsername(data.username);
        if (u) return u;
        if (data.password.length < 6) return 'Password must be at least 6 characters.';
        if (data.password !== data.confirm) return 'Passwords do not match.';
        return null;
      },
      render: () => (
        <>
          <h2>Create the administrator account</h2>
          <div className="field">
            <label htmlFor="name">
              Full name <span className="req">*</span>
            </label>
            <input id="name" type="text" value={data.name} onChange={set('name')} />
          </div>
          <div className="field">
            <label htmlFor="username">
              Username <span className="req">*</span>
            </label>
            <input id="username" type="text" autoCapitalize="none" value={data.username} onChange={set('username')} placeholder="e.g. amina.admin" />
          </div>
          <div className="form-row">
            <div className="field">
              <label htmlFor="pw">
                Password <span className="req">*</span>
              </label>
              <input id="pw" type="password" autoComplete="new-password" value={data.password} onChange={set('password')} />
            </div>
            <div className="field">
              <label htmlFor="pw2">
                Confirm password <span className="req">*</span>
              </label>
              <input id="pw2" type="password" autoComplete="new-password" value={data.confirm} onChange={set('confirm')} />
            </div>
          </div>
        </>
      ),
    },
    {
      title: 'Review',
      render: () => (
        <>
          <h2>Review</h2>
          <table className="summary-table">
            <tbody>
              <tr>
                <td>Organisation</td>
                <td>{data.orgName}</td>
              </tr>
              <tr>
                <td>Logo</td>
                <td>{data.logo ? <img src={data.logo.url} alt="Logo" style={{ height: 40 }} /> : 'None'}</td>
              </tr>
              <tr>
                <td>Administrator</td>
                <td>{data.name}</td>
              </tr>
              <tr>
                <td>Username</td>
                <td>{data.username.toLowerCase()}</td>
              </tr>
            </tbody>
          </table>
        </>
      ),
    },
  ];

  const finish = async () => {
    setBusy(true);
    try {
      await registerFirstAdmin({ ...data, logoUrl: data.logo?.url });
      setDone(true);
    } catch (err) {
      throw new Error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>First-time setup</h1>
          <p>This runs only once.</p>
        </div>
      </div>
      <Wizard steps={steps} onFinish={finish} finishLabel="Finish setup" busy={busy} />
    </>
  );
}
