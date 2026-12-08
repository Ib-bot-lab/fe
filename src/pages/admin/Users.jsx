import { useCallback, useEffect, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import Loading from '../../components/Loading';
import LoginSlip from '../../components/LoginSlip';
import ConfirmDialog from '../../components/ConfirmDialog';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { listUsers } from '../../services/data';
import { createAccountByAdmin, resetLoginByAdmin, suggestUsername, validateUsername } from '../../services/accounts';
import { formatDate, friendlyError } from '../../services/helpers';
import { logAction } from '../../services/log';

export default function Users() {
  const { profile, settings } = useAuth();
  const [users, setUsers] = useState(null);
  const [tab, setTab] = useState('judge');
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', role: 'judge', username: '' });
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [slip, setSlip] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const all = await listUsers();
    setUsers(all.filter((u) => !u.replacedBy).sort((a, b) => a.name.localeCompare(b.name)));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!users) return <Loading />;

  const shown = users.filter((u) => u.role === tab);

  const openAdd = (role) => {
    setForm({ name: '', phone: '', role, username: '' });
    setFormError('');
    setAdding(true);
  };

  const fillUsername = async () => {
    if (form.name.trim() && !form.username) {
      const u = await suggestUsername(form.name, form.role).catch(() => '');
      setForm((f) => ({ ...f, username: u }));
    }
  };

  const create = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return setFormError('Please enter the full name.');
    if (form.username) {
      const problem = validateUsername(form.username);
      if (problem) return setFormError(problem);
    }
    setBusy(true);
    setFormError('');
    try {
      const details = await createAccountByAdmin(form);
      await logAction(profile, `Created ${form.role} account`, `${details.name} (${details.username})`);
      setAdding(false);
      setSlip(details);
      load();
    } catch (err) {
      setFormError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const doConfirm = async () => {
    const { kind, user } = confirm;
    setBusy(true);
    try {
      if (kind === 'reset') {
        const details = await resetLoginByAdmin(user);
        await logAction(profile, 'Reset login', `${user.name} (${user.username})`);
        setSlip(details);
      } else {
        const active = kind === 'enable';
        await updateDoc(doc(db, 'users', user.uid), { active });
        await logAction(profile, active ? 'Turned on account' : 'Turned off account', `${user.name} (${user.username})`);
        setMsg(`${user.name}'s account is now ${active ? 'on' : 'off'}.`);
      }
      setConfirm(null);
      load();
    } catch (err) {
      setMsg(friendlyError(err));
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Users</h1>
          <p>Create judge logins, reset passwords and turn accounts on or off.</p>
        </div>
        <div className="btn-row" style={{ margin: 0 }}>
          <button type="button" className="btn btn-primary" onClick={() => openAdd('judge')}>
            + Add judge
          </button>
          <button type="button" className="btn btn-light" onClick={() => openAdd('admin')}>
            + Add admin
          </button>
        </div>
      </div>

      {msg && <div className="alert alert-info">{msg}</div>}

      <div className="tabs">
        {[
          ['judge', 'Judges'],
          ['presenter', 'Presenters'],
          ['admin', 'Administrators'],
        ].map(([k, l]) => (
          <button key={k} type="button" className={`tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>
            {l} ({users.filter((u) => u.role === k).length})
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="card empty">No {tab}s yet.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Username</th>
                <th>Phone</th>
                <th>Created</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map((u) => (
                <tr key={u.uid}>
                  <td>
                    <strong>{u.name}</strong>
                  </td>
                  <td>
                    <code>{u.username}</code>
                  </td>
                  <td>{u.phone || '—'}</td>
                  <td>{formatDate(u.createdAt)}</td>
                  <td>
                    {u.active === false ? (
                      <StatusBadge status="closed" label="Off" />
                    ) : u.mustChangePassword ? (
                      <StatusBadge status="pending" label="Not logged in yet" />
                    ) : (
                      <StatusBadge status="open" label="Active" />
                    )}
                  </td>
                  <td>
                    {u.uid !== profile.uid && (
                      <div className="btn-row" style={{ margin: 0, flexWrap: 'nowrap' }}>
                        <button type="button" className="btn btn-light btn-sm" onClick={() => setConfirm({ kind: 'reset', user: u })} disabled={u.active === false}>
                          Reset password
                        </button>
                        {u.active === false ? (
                          <button type="button" className="btn btn-light btn-sm" onClick={() => setConfirm({ kind: 'enable', user: u })}>
                            Turn on
                          </button>
                        ) : (
                          <button type="button" className="btn btn-light btn-sm" onClick={() => setConfirm({ kind: 'disable', user: u })}>
                            Turn off
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {adding && (
        <div className="modal-backdrop">
          <form className="modal" onSubmit={create} noValidate>
            <h2>Add {form.role === 'admin' ? 'an administrator' : 'a judge'}</h2>
            <p className="muted small">No email needed. A username and temporary password are created for them.</p>
            <div className="field">
              <label htmlFor="u-name">
                Full name <span className="req">*</span>
              </label>
              <input id="u-name" type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} onBlur={fillUsername} />
            </div>
            <div className="field">
              <label htmlFor="u-phone">Phone (optional)</label>
              <input id="u-phone" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="u-username">Username</label>
              <input id="u-username" type="text" autoCapitalize="none" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })} placeholder="Created automatically" />
              <p className="help">Leave empty to create one automatically, e.g. musa.judge</p>
            </div>
            {formError && <div className="alert alert-error">{formError}</div>}
            <div className="btn-row right">
              <button type="button" className="btn btn-light" onClick={() => setAdding(false)} disabled={busy}>
                Cancel
              </button>
              <button className="btn btn-primary" disabled={busy}>
                {busy ? 'Creating…' : 'Create login'}
              </button>
            </div>
          </form>
        </div>
      )}

      {confirm && (
        <ConfirmDialog
          title={
            confirm.kind === 'reset'
              ? `Reset ${confirm.user.name}'s password?`
              : confirm.kind === 'disable'
              ? `Turn off ${confirm.user.name}'s account?`
              : `Turn on ${confirm.user.name}'s account?`
          }
          message={
            confirm.kind === 'reset'
              ? 'A new temporary password will be created and shown to you once. Their old password stops working. They keep their username and all their data.'
              : confirm.kind === 'disable'
              ? 'They will not be able to log in. Their pitches and scores are kept.'
              : 'They will be able to log in again.'
          }
          confirmLabel={confirm.kind === 'reset' ? 'Reset password' : confirm.kind === 'disable' ? 'Turn off' : 'Turn on'}
          danger={confirm.kind === 'disable'}
          busy={busy}
          onConfirm={doConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}

      {slip && <LoginSlip details={slip} orgName={settings?.orgName} onClose={() => setSlip(null)} />}
    </>
  );
}
