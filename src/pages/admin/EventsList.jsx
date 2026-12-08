import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Loading from '../../components/Loading';
import StatusBadge from '../../components/StatusBadge';
import { listEvents } from '../../services/data';
import { formatDate } from '../../services/helpers';

export default function EventsList() {
  const [events, setEvents] = useState(null);

  useEffect(() => {
    listEvents().then(setEvents).catch(() => setEvents([]));
  }, []);

  if (!events) return <Loading />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Events</h1>
          <p>All pitch competitions.</p>
        </div>
        <Link to="/admin/events/new" className="btn btn-primary">
          + Create event
        </Link>
      </div>

      {events.length === 0 ? (
        <div className="card empty">
          <div className="empty-icon">🏁</div>
          <p>No events yet.</p>
          <Link to="/admin/events/new" className="btn btn-primary">
            Create your first event
          </Link>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Event</th>
                <th>Deadline</th>
                <th>Rounds</th>
                <th>Stage</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {events.map((ev) => (
                <tr key={ev.id}>
                  <td>
                    <strong>{ev.name}</strong>
                  </td>
                  <td>{formatDate(ev.deadline)}</td>
                  <td>{ev.rounds?.map((r) => r.name).join(' → ')}</td>
                  <td>{ev.status === 'judging' ? ev.rounds?.[ev.currentRound]?.name : '—'}</td>
                  <td>
                    <StatusBadge status={ev.status} />
                  </td>
                  <td>
                    <Link to={`/admin/events/${ev.id}`} className="btn btn-light btn-sm">
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
