import { useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { friendlyError } from '../../services/helpers';

export default function Profile() {
  const { profile } = useAuth();
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone || '');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    if (!name.trim()) return setMsg('Name cannot be empty.');
    setBusy(true);
    try {
      await updateDoc(doc(db, 'users', profile.uid), { name: name.trim(), phone: phone.trim() });
      setMsg('Profile saved.');
    } catch (err) {
      setMsg(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ maxWidth: 560 }}>
      <div className="page-head">
        <div>
          <h1>My profile</h1>
          <p>
            Username: <code>{profile.username}</code> · Role: {profile.role}
          </p>
        </div>
      </div>
      <form className="card" onSubmit={save} noValidate>
        <div className="field">
          <label htmlFor="p-name">Full name</label>
          <input id="p-name" type="text" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="p-phone">Phone</label>
          <input id="p-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        {msg && <div className="alert alert-info">{msg}</div>}
        <button className="btn btn-primary" disabled={busy}>
          Save
        </button>
      </form>
      <div className="card">
        <h2 className="card-title">Password</h2>
        <Link to="/change-password" className="btn btn-light">
          Change password
        </Link>
      </div>
    </div>
  );
}
