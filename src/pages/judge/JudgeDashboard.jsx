import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Loading from '../../components/Loading';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { loadJudgeWork } from '../../services/judgeData';
import { formatDate } from '../../services/helpers';

export default function JudgeDashboard() {
  const { profile } = useAuth();
  const [work, setWork] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    loadJudgeWork(profile.uid)
      .then((r) => setWork(r.work))
      .catch((e) => {
        setError(e.message);
        setWork([]);
      });
  }, [profile.uid]);

  if (!work) return <Loading />;

  const active = work.filter((w) => w.round && w.items.length);
  const waiting = work.filter((w) => w.event.status === 'open');
  const left = active.flatMap((w) => w.items.filter((i) => i.state !== 'done').map((i) => ({ ...i, event: w.event, round: w.round })));
  const next = left[0];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Hello, {profile.name.split(' ')[0]} 👋</h1>
          <p>Pitches assigned to you.</p>
        </div>
      </div>
      {error && <div className="alert alert-error">{error}</div>}

      {next ? (
        <div className="next-action">
          <p>
            You have {left.length} pitch{left.length === 1 ? '' : 'es'} left to score
          </p>
          <Link to={`/judge/score/${next.event.id}/${next.round.id}/${next.pitch.id}`} className="btn btn-primary btn-lg">
            Continue → {next.pitch.teamName}
          </Link>
        </div>
      ) : active.length ? (
        <div className="alert alert-success">✅ You have scored every pitch assigned to you. Thank you!</div>
      ) : null}

      {active.map(({ event, round, items }) => {
        const done = items.filter((i) => i.state === 'done').length;
        return (
          <div key={event.id} className="card">
            <div className="card-title">
              <div>
                <h2 style={{ margin: 0 }}>{event.name}</h2>
                <span className="muted small">
                  {round.name}
                  {round.date ? ` · ${formatDate(round.date)}` : ''}
                </span>
              </div>
              <span className="badge badge-scoring">
                {done}/{items.length} scored
              </span>
            </div>
            <div className="bar" style={{ marginBottom: 10 }}>
              <div className="bar-fill" style={{ width: `${(done / items.length) * 100}%` }} />
            </div>
            <ul className="list">
              {items.map(({ pitch, state }) => (
                <li key={pitch.id} className="list-item">
                  <div>
                    <h3>
                      {state === 'done' ? '✅ ' : ''}
                      {pitch.teamName}
                    </h3>
                    <span className="muted small">{pitch.title}</span>
                  </div>
                  <div className="btn-row" style={{ margin: 0 }}>
                    {state === 'done' ? (
                      <StatusBadge status="locked" label="Submitted" />
                    ) : state === 'draft' ? (
                      <StatusBadge status="draft" label="In progress" />
                    ) : (
                      <StatusBadge status="pending" />
                    )}
                    <Link
                      to={`/judge/score/${event.id}/${round.id}/${pitch.id}`}
                      className={`btn btn-sm ${state === 'done' ? 'btn-light' : 'btn-primary'}`}
                    >
                      {state === 'done' ? 'View' : state === 'draft' ? 'Continue' : 'Score'}
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      })}

      {waiting.map(({ event }) => (
        <div key={event.id} className="card">
          <div className="card-title">
            <h2 style={{ margin: 0 }}>{event.name}</h2>
            <StatusBadge status="open" label="Accepting pitches" />
          </div>
          <p className="muted" style={{ margin: 0 }}>
            Judging starts after submissions close on {formatDate(event.deadline)}. You will get a notification.
          </p>
        </div>
      ))}

      {!active.length && !waiting.length && (
        <div className="card empty">
          <div className="empty-icon">📭</div>
          <p>No pitches to score right now. You will get a notification when pitches are ready.</p>
        </div>
      )}
    </>
  );
}
