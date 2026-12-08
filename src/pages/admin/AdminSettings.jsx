import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, query, updateDoc, where, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase';
import FileUpload from '../../components/FileUpload';
import ConfirmDialog from '../../components/ConfirmDialog';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { listEvents } from '../../services/data';
import { friendlyError, formatDate } from '../../services/helpers';
import { logAction } from '../../services/log';

export default function AdminSettings() {
  const { profile, settings } = useAuth();
  const [orgName, setOrgName] = useState(settings?.orgName || '');
  const [logo, setLogo] = useState(settings?.logoUrl ? { url: settings.logoUrl, name: 'Current logo' } : null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [events, setEvents] = useState([]);
  const [confirm, setConfirm] = useState(null);
  const [typed, setTyped] = useState('');

  const loadEvents = () => listEvents().then(setEvents).catch(() => setEvents([]));
  useEffect(() => {
    loadEvents();
  }, []);

  const saveOrg = async () => {
    if (!orgName.trim()) return setMsg('Organisation name cannot be empty.');
    setBusy(true);
    try {
      await updateDoc(doc(db, 'settings', 'app'), { orgName: orgName.trim(), logoUrl: logo?.url || '' });
      await logAction(profile, 'Updated organisation settings', orgName.trim());
      setMsg('Settings saved.');
    } catch (err) {
      setMsg(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const archive = async (ev) => {
    await updateDoc(doc(db, 'events', ev.id), { status: 'archived' });
    await logAction(profile, 'Archived event', ev.name);
  };

  const deleteEventData = async (ev) => {
    const refs = [];
    for (const col of ['pitches', 'evaluations', 'results']) {
      const snap = await getDocs(query(collection(db, col), where('eventId', '==', ev.id)));
      snap.docs.forEach((d) => refs.push(d.ref));
    }
    ev.rounds.forEach((r) => refs.push(doc(db, 'leaderboards', `${ev.id}_${r.id}`)));
    for (let i = 0; i < refs.length; i += 450) {
      const batch = writeBatch(db);
      refs.slice(i, i + 450).forEach((r) => batch.delete(r));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'events', ev.id));
    await logAction(profile, 'Deleted event data', `${ev.name} (${refs.length} records)`);
  };

  const doConfirm = async () => {
    setBusy(true);
    try {
      if (confirm.kind === 'archive') await archive(confirm.event);
      else await deleteEventData(confirm.event);
      setMsg(confirm.kind === 'archive' ? `"${confirm.event.name}" archived.` : `"${confirm.event.name}" and all its data were deleted.`);
      setConfirm(null);
      setTyped('');
      loadEvents();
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
          <h1>Settings</h1>
          <p>Organisation details and data management.</p>
        </div>
      </div>
      {msg && <div className="alert alert-info">{msg}</div>}

      <div className="card">
        <h2 className="card-title">Organisation</h2>
        <div className="field">
          <label htmlFor="org">Organisation name</label>
          <input id="org" type="text" value={orgName} onChange={(e) => setOrgName(e.target.value)} />
        </div>
        <FileUpload label="Logo" accept="image/*" folder="pitching-evaluator/branding" value={logo} onChange={setLogo} />
        <button type="button" className="btn btn-primary" onClick={saveOrg} disabled={busy}>
          Save
        </button>
      </div>

      <div className="card">
        <h2 className="card-title">Data management</h2>
        <p className="muted">
          When an event is over, archive it to hide it from the home page, or delete it to permanently remove its pitches,
          scores and results (data retention).
        </p>
        {events.length === 0 ? (
          <p className="muted">No events.</p>
        ) : (
          <ul className="list">
            {events.map((ev) => (
              <li key={ev.id} className="list-item">
                <div>
                  <h3>{ev.name}</h3>
                  <span className="muted small">Created {formatDate(ev.createdAt)}</span>
                </div>
                <div className="btn-row" style={{ margin: 0 }}>
                  <StatusBadge status={ev.status} />
                  {['closed', 'completed'].includes(ev.status) && (
                    <button type="button" className="btn btn-light btn-sm" onClick={() => setConfirm({ kind: 'archive', event: ev })}>
                      Archive
                    </button>
                  )}
                  {['closed', 'archived', 'completed'].includes(ev.status) && (
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirm({ kind: 'delete', event: ev })}>
                      Delete data
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="small muted">Only finished events can be archived or deleted.</p>
      </div>

      {confirm?.kind === 'archive' && (
        <ConfirmDialog
          title={`Archive "${confirm.event.name}"?`}
          message="It will be hidden from the home page. Data is kept."
          confirmLabel="Archive"
          busy={busy}
          onConfirm={doConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm?.kind === 'delete' && (
        <ConfirmDialog
          title={`Permanently delete "${confirm.event.name}"?`}
          message="All pitches, scores and results of this event will be deleted. This cannot be undone. User accounts are not deleted."
          confirmLabel="Delete permanently"
          danger
          busy={busy}
          confirmDisabled={typed !== confirm.event.name}
          onConfirm={doConfirm}
          onCancel={() => {
            setConfirm(null);
            setTyped('');
          }}
        >
          <div className="field">
            <label htmlFor="type-name">Type the event name to confirm</label>
            <input id="type-name" type="text" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </div>
        </ConfirmDialog>
      )}
    </>
  );
}
