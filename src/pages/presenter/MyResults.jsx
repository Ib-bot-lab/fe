import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import Loading from '../../components/Loading';
import StatusBadge from '../../components/StatusBadge';
import ProgressTracker from '../../components/ProgressTracker';
import { useAuth } from '../../context/AuthContext';
import { getEvent } from '../../services/data';
import { listMyResults, trackerSteps, outcomeText } from '../../services/presenterData';

export default function MyResults() {
  const { pitchId } = useParams();
  const { profile } = useAuth();
  const [state, setState] = useState(null);

  useEffect(() => {
    (async () => {
      const snap = await getDoc(doc(db, 'pitches', pitchId));
      if (!snap.exists()) return setState({ missing: true });
      const pitch = { id: snap.id, ...snap.data() };
      const [event, results] = await Promise.all([getEvent(pitch.eventId), listMyResults(profile.uid)]);
      setState({
        pitch,
        event,
        results: results.filter((r) => r.pitchId === pitchId).sort((a, b) => b.roundIndex - a.roundIndex),
      });
    })().catch(() => setState({ missing: true }));
  }, [pitchId, profile.uid]);

  if (!state) return <Loading />;
  if (state.missing) {
    return (
      <div className="card empty">
        Results not found. <Link to="/presenter">Back</Link>
      </div>
    );
  }
  const { pitch, event, results } = state;

  return (
    <>
      <Link to="/presenter" className="back-link">
        ← My dashboard
      </Link>
      <div className="page-head">
        <div>
          <h1>My results</h1>
          <p>
            {pitch.teamName} · {pitch.title} · {event.name}
          </p>
        </div>
      </div>

      <div className="card">
        <ProgressTracker steps={trackerSteps(pitch, event)} />
        <p style={{ marginBottom: 0, fontSize: '1.15rem' }}>
          <strong>{outcomeText(pitch, event)}</strong>
        </p>
      </div>

      {results.length === 0 && (
        <div className="card empty">
          {event.settings?.showResults === false
            ? 'The organisers have chosen not to share detailed scores for this competition.'
            : 'No results have been published for your pitch yet.'}
        </div>
      )}

      {results.map((r) => (
        <div key={r.id} className="card">
          <div className="card-title">
            <h2 style={{ margin: 0 }}>{r.roundName}</h2>
            {r.isFinal ? (
              r.rank <= 3 ? (
                <StatusBadge status="winner" label={`Winner #${r.rank}`} />
              ) : (
                <StatusBadge status="done" label="Finalist" />
              )
            ) : r.qualified ? (
              <StatusBadge status="qualified" />
            ) : (
              <StatusBadge status="eliminated" />
            )}
          </div>
          <div className="grid grid-3" style={{ marginBottom: 18 }}>
            <div className="stat">
              <div className="stat-value">#{r.rank}</div>
              <div className="stat-label">of {r.totalTeams} teams</div>
            </div>
            <div className="stat">
              <div className="stat-value">
                {r.average}
                <span className="muted" style={{ fontSize: '1rem' }}>
                  /{r.maxTotal}
                </span>
              </div>
              <div className="stat-label">Average score</div>
            </div>
            <div className="stat">
              <div className="stat-value">{r.judgesCount}</div>
              <div className="stat-label">Judges</div>
            </div>
          </div>

          <h3>Score per criterion</h3>
          {r.perCriterion.map((c) => (
            <div key={c.id} className="bar-row">
              <span className="small">{c.name}</span>
              <div className="bar">
                <div className="bar-fill" style={{ width: `${(c.average / c.max) * 100}%` }} />
              </div>
              <span className="num small">
                {c.average}/{c.max}
              </span>
            </div>
          ))}

          {r.comments.some((c) => c.overall || c.remarks.length) && (
            <>
              <h3>Judges’ feedback</h3>
              {r.comments
                .filter((c) => c.overall || c.remarks.length)
                .map((c) => (
                  <div key={c.judge} className="card" style={{ background: 'var(--grey-50)' }}>
                    <strong>{c.judge}</strong>
                    {c.overall && <p style={{ margin: '6px 0' }}>{c.overall}</p>}
                    {c.remarks.length > 0 && (
                      <ul className="small" style={{ margin: 0 }}>
                        {c.remarks.map((x) => (
                          <li key={x.criterion}>
                            <strong>{x.criterion}:</strong> {x.remark}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
            </>
          )}
        </div>
      ))}
    </>
  );
}
