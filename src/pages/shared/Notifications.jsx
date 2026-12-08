import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, doc, onSnapshot, query, updateDoc, where, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase';
import Loading from '../../components/Loading';
import { useAuth } from '../../context/AuthContext';
import { formatDate } from '../../services/helpers';

export default function Notifications() {
  const { user } = useAuth();
  const [items, setItems] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const q = query(collection(db, 'notifications'), where('userId', '==', user.uid));
    return onSnapshot(
      q,
      (snap) =>
        setItems(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0))
        ),
      () => setItems([])
    );
  }, [user.uid]);

  if (!items) return <Loading />;
  const unread = items.filter((n) => !n.read);

  const open = async (n) => {
    if (!n.read) await updateDoc(doc(db, 'notifications', n.id), { read: true });
    if (n.link) navigate(n.link);
  };

  const markAll = async () => {
    const batch = writeBatch(db);
    unread.forEach((n) => batch.update(doc(db, 'notifications', n.id), { read: true }));
    await batch.commit();
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Notifications</h1>
          <p>{unread.length ? `${unread.length} unread` : 'All caught up'}</p>
        </div>
        {unread.length > 0 && (
          <button type="button" className="btn btn-light" onClick={markAll}>
            Mark all as read
          </button>
        )}
      </div>
      {items.length === 0 ? (
        <div className="card empty">
          <div className="empty-icon">🔔</div>
          <p>No notifications yet.</p>
        </div>
      ) : (
        <div className="card">
          <ul className="list">
            {items.map((n) => (
              <li
                key={n.id}
                className="list-item"
                style={{ cursor: 'pointer', fontWeight: n.read ? 400 : 600 }}
                onClick={() => open(n)}
              >
                <span>
                  {!n.read && <span style={{ color: 'var(--primary)' }}>● </span>}
                  {n.message}
                </span>
                <span className="muted small" style={{ whiteSpace: 'nowrap' }}>
                  {formatDate(n.createdAt, true)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
