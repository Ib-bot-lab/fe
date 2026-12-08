import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db } from '../../firebase';
import Loading from '../../components/Loading';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { listEvents, listAllPitches, listEvaluations, listUsers } from '../../services/data';
import { computeRoundResults, maxTotal } from '../../services/scoring';
import { formatDate } from '../../services/helpers';

export default function AdminDashboard() {
  const { profile } = useAuth();
  const [data, setData] = useState(null);

  useEffect(() => {
    (async () => {
      const [events, pitches, judges, logs] = await Promise.all([
        listEvents(),
        listAllPitches(),
        listUsers('judge'),
        getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(6)))
          .then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })))
          .catch(() => []),
      ]);
      // Focus on the most important current event
      const focus =
        events.find((e) => e.status === 'judging') || events.find((e) => e.status === 'open') || events.find((e) => e.status === 'completed') || null;
      let focusInfo = null;
      if (focus) {
        const evals = await listEvaluations(focus.id);
        const round = focus.rounds[focus.currentRound ?? 0];
        const fp = pitches.filter((p) => p.eventId === focus.id && p.status === 'submitted');
        const roundPitches = fp.filter((p) => (round.pitchIds || []).includes(p.id));
        const rows = computeRoundResults({ pitches: roundPitches, evaluations: evals, round, criteria: focus.criteria });
        const expected = rows.reduce((s, r) => s + r.expectedCount, 0);
        const done = rows.reduce((s, r) => s + Math.min(r.submittedCount, r.expectedCount), 0);
        const submittedEvals = evals.filter((e) => e.status === 'submitted');
        const critAvg = focus.criteria.map((c) => {
          const vals = submittedEvals.map((e) => Number(e.scores?.[c.id]?.score ?? 0));
          return { ...c, avg: vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0 };
        });
        focusInfo = { event: focus, round, pitchCount: fp.length, rows, expected, done, critAvg, hasScores: submittedEvals.length > 0 };
      }
      setData({ events, pitches, judges: judges.filter((j) => j.active !== false), logs, focusInfo });
    })();
  }, []);

  if (!data) return <Loading />;
  const { events, pitches, judges, logs, focusInfo } = data;
  const active = events.filter((e) => ['open', 'judging'].includes(e.status));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Welcome, {profile.name.split(' ')[0]} 👋</h1>
          <p>Here is what is happening.</p>
        </div>
        <Link to="/admin/events/new" className="btn btn-primary">
          + Create event
        </Link>
      </div>

      <NextStep events={events} focusInfo={focusInfo} judges={judges} />

      <div className="grid grid-4" style={{ marginBottom: 20 }}>
        <Stat value={active.length} label="Active events" />
        <Stat value={pitches.filter((p) => p.status === 'submitted').length} label="Pitches submitted" />
        <Stat value={judges.length} label="Judges" />
        <Stat
          value={focusInfo?.expected ? `${Math.round((focusInfo.done / focusInfo.expected) * 100)}%` : '—'}
          label={focusInfo?.event.status === 'judging' ? `${focusInfo.round.name} scored` : 'Scoring progress'}
        />
      </div>

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        {focusInfo && (
          <div className="card">
            <div className="card-title">
              <h2 style={{ margin: 0 }}>{focusInfo.event.name}</h2>
              <StatusBadge status={focusInfo.event.status} />
            </div>
            {focusInfo.event.status === 'judging' && (
              <>
                <p className="small muted">
                  {focusInfo.round.name}: {focusInfo.done} of {focusInfo.expected} scores submitted
                </p>
                <div className="bar" style={{ marginBottom: 16 }}>
                  <div className="bar-fill" style={{ width: `${focusInfo.expected ? (focusInfo.done / focusInfo.expected) * 100 : 0}%` }} />
                </div>
              </>
            )}
            {focusInfo.hasScores ? (
              <>
                <h3>Average score per criterion</h3>
                {focusInfo.critAvg.map((c) => (
                  <div key={c.id} className="bar-row">
                    <span className="small">{c.name}</span>
                    <div className="bar">
                      <div className="bar-fill" style={{ width: `${(c.avg / c.max) * 100}%` }} />
                    </div>
                    <span className="num small">
                      {c.avg}/{c.max}
                    </span>
                  </div>
                ))}
                <h3>Top pitches ({focusInfo.round.name})</h3>
                <ol>
                  {focusInfo.rows
                    .filter((r) => r.submittedCount)
                    .slice(0, 5)
                    .map((r) => (
                      <li key={r.pitchId}>
                        <strong>{r.teamName}</strong> — {r.average}/{maxTotal(focusInfo.event.criteria)}
                      </li>
                    ))}
                </ol>
              </>
            ) : (
              <p className="muted">{focusInfo.pitchCount} pitches submitted. Scores will appear here once judges start scoring.</p>
            )}
            <Link to={`/admin/events/${focusInfo.event.id}`} className="btn btn-light btn-sm">
              Open event
            </Link>
          </div>
        )}

        <div className="card">
          <div className="card-title">
            <h2 style={{ margin: 0 }}>Recent activity</h2>
            <Link to="/admin/audit" className="small">
              See all
            </Link>
          </div>
          {logs.length === 0 ? (
            <p className="muted">No activity yet.</p>
          ) : (
            <ul className="list">
              {logs.map((l) => (
                <li key={l.id} className="list-item">
                  <div>
                    <strong>{l.userName}</strong> {l.action.toLowerCase()}
                    <br />
                    <span className="muted small">{l.details}</span>
                  </div>
                  <span className="muted small">{formatDate(l.createdAt, true)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}

function Stat({ value, label }) {
  return (
    <div className="stat">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

function NextStep({ events, focusInfo, judges }) {
  let text;
  let link;
  let label;
  if (!events.length) {
    if (!judges.length) {
      text = 'Start by creating your first pitch competition. You can add judges inside the wizard.';
    } else {
      text = 'Create your first pitch competition.';
    }
    link = '/admin/events/new';
    label = 'Create event';
  } else if (focusInfo?.event.status === 'judging') {
    const left = focusInfo.expected - focusInfo.done;
    text = left > 0 ? `${focusInfo.round.name}: ${left} score(s) still to come from judges.` : `${focusInfo.round.name}: all scores are in!`;
    link = left > 0 ? `/admin/events/${focusInfo.event.id}` : `/admin/events/${focusInfo.event.id}/publish`;
    label = left > 0 ? 'View progress' : 'Review & publish';
  } else if (focusInfo?.event.status === 'open') {
    text = `${focusInfo.event.name} is accepting pitches (${focusInfo.pitchCount} so far).`;
    link = `/admin/events/${focusInfo.event.id}`;
    label = 'Manage event';
  } else if (focusInfo?.event.status === 'completed') {
    text = `${focusInfo.event.name} is finished. Export the results and close the event.`;
    link = `/admin/events/${focusInfo.event.id}`;
    label = 'Open event';
  } else {
    return null;
  }
  return (
    <div className="next-action">
      <p>{text}</p>
      <Link to={link} className="btn btn-primary">
        {label} →
      </Link>
    </div>
  );
}
