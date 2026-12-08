import { useEffect, useState } from 'react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db } from '../../firebase';
import Loading from '../../components/Loading';
import { formatDate } from '../../services/helpers';

export default function AuditLog() {
  const [logs, setLogs] = useState(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(300)))
      .then((s) => setLogs(s.docs.map((d) => ({ id: d.id, ...d.data() }))))
      .catch(() => setLogs([]));
  }, []);

  if (!logs) return <Loading />;
  const shown = logs.filter((l) => `${l.userName} ${l.action} ${l.details}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Audit log</h1>
          <p>A permanent record of important actions. Entries cannot be edited or deleted.</p>
        </div>
      </div>
      <div className="field" style={{ maxWidth: 360 }}>
        <input type="search" placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {shown.length === 0 ? (
        <div className="card empty">No entries.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>Action</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((l) => (
                <tr key={l.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{formatDate(l.createdAt, true)}</td>
                  <td>
                    {l.userName} <span className="muted small">({l.role})</span>
                  </td>
                  <td>{l.action}</td>
                  <td className="small">{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
