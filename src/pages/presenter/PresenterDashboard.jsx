import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Loading from '../../components/Loading';
import StatusBadge from '../../components/StatusBadge';
import ProgressTracker from '../../components/ProgressTracker';
import { useAuth } from '../../context/AuthContext';
import { listEvents } from '../../services/data';
import { listMyPitches, trackerSteps, outcomeText } from '../../services/presenterData';
import { formatDate, isPastDate } from '../../services/helpers';

export default function PresenterDashboard() {
  const { profile } = useAuth();
  const [data, setData] = useState(null);

  useEffect(() => {
    Promise.all([listEvents(), listMyPitches(profile.uid)])
      .then(([events, pitches]) => setData({ events, pitches }))
      .catch(() => setData({ events: [], pitches: [] }));
  }, [profile.uid]);

  if (!data) return <Loading />;
  const { events, pitches } = data;
  const byEvent = (id) => pitches.find((p) => p.eventId === id);
  const openEvents = events.filter((e) => e.status === 'open' && !isPastDate(e.deadline));
  const notStarted = openEvents.filter((e) => !byEvent(e.id));
  const mine = pitches
    .map((p) => ({ pitch: p, event: events.find((e) => e.id === p.eventId) }))
    .filter((x) => x.event && x.event.status !== 'archived');

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Hello, {profile.name.split(' ')[0]} 👋</h1>
          <p>Submit your pitch and follow its progress here.</p>
        </div>
      </div>

      {notStarted.length > 0 && (
        <div className="next-action">
          <p>📣 {notStarted[0].name} is open for pitches until {formatDate(notStarted[0].deadline)}.</p>
          <Link to={`/presenter/submit/${notStarted[0].id}`} className="btn btn-primary btn-lg">
            Start my pitch
          </Link>
        </div>
      )}

      {mine.length > 0 && <h2>My pitches</h2>}
      {mine.map(({ pitch, event }) => {
        const canEdit = event.status === 'open' && !isPastDate(event.deadline);
        return (
          <div key={pitch.id} className="card">
            <div className="card-title">
              <div>
                <h2 style={{ margin: 0 }}>{pitch.title}</h2>
                <span className="muted small">
                  {pitch.teamName} · {event.name}
                </span>
              </div>
              <StatusBadge status={event.status} />
            </div>
            <ProgressTracker steps={trackerSteps(pitch, event)} />
            <p>
              <strong>{outcomeText(pitch, event)}</strong>
            </p>
            <div className="btn-row" style={{ marginBottom: 0 }}>
              <Link to={`/presenter/pitch/${pitch.id}`} className="btn btn-light btn-sm">
                View my pitch
              </Link>
              {canEdit && (
                <Link to={`/presenter/submit/${event.id}`} className="btn btn-light btn-sm">
                  Edit pitch
                </Link>
              )}
              {(event.rounds || []).some((r) => r.status === 'completed') && (
                <Link to={`/presenter/results/${pitch.id}`} className="btn btn-primary btn-sm">
                  My results
                </Link>
              )}
            </div>
          </div>
        );
      })}

      {notStarted.length > 1 && (
        <>
          <h2>Other open competitions</h2>
          {notStarted.slice(1).map((ev) => (
            <div key={ev.id} className="card">
              <div className="card-title">
                <h3 style={{ margin: 0 }}>{ev.name}</h3>
                <Link to={`/presenter/submit/${ev.id}`} className="btn btn-primary btn-sm">
                  Start my pitch
                </Link>
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                Deadline {formatDate(ev.deadline)}
              </p>
            </div>
          ))}
        </>
      )}

      {!mine.length && !notStarted.length && (
        <div className="card empty">
          <div className="empty-icon">📭</div>
          <p>There are no competitions open right now. Check back later.</p>
        </div>
      )}
    </>
  );
}
