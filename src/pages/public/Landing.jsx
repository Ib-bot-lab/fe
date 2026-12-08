import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth, homePathFor } from '../../context/AuthContext';
import StatusBadge from '../../components/StatusBadge';
import Loading from '../../components/Loading';
import { formatDate } from '../../services/helpers';
import './Landing.css';

export default function Landing() {
  const { profile, loading, setupDone, settings } = useAuth();
  const [events, setEvents] = useState([]);

  useEffect(() => {
    getDocs(collection(db, 'events'))
      .then((snap) =>
        setEvents(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((e) => ['open', 'judging', 'completed'].includes(e.status))
        )
      )
      .catch(() => setEvents([]));
  }, []);

  if (loading) return <Loading />;
  if (profile) return <Navigate to={homePathFor(profile)} replace />;

  return (
    <div className="landing">
      <section className="hero">
        <div>
          <span className="hero-tag">Academic prototype · {settings?.orgName || 'KASITDA case study'}</span>
          <h1>
            Fair, simple and <em>organised</em> pitch evaluation
          </h1>
          <p>
            Pitching Evaluator helps programme organisers run pitch competitions from start to finish: teams submit
            their ideas, judges score every pitch on the same criteria, and results are calculated automatically.
          </p>
          <div className="btn-row">
            {setupDone ? (
              <>
                <Link to="/register" className="btn btn-primary btn-lg">
                  Submit your pitch
                </Link>
                <Link to="/login" className="btn btn-light btn-lg">
                  Log in
                </Link>
              </>
            ) : (
              <Link to="/setup" className="btn btn-primary btn-lg">
                Set up the system
              </Link>
            )}
          </div>
        </div>
        <div className="hero-card card" aria-hidden="true">
          <p className="muted small" style={{ margin: 0 }}>Example score · AgroLink</p>
          <div className="hero-score">
            <strong>64</strong>
            <span>/ 80 · Rank #2</span>
          </div>
          {['Problem Definition', 'Innovation', 'Feasibility', 'Impact'].map((c, i) => (
            <div key={c} className="bar-row">
              <span>{c}</span>
              <div className="bar">
                <div className="bar-fill" style={{ width: `${[80, 70, 60, 90][i]}%` }} />
              </div>
              <span className="num">{[8, 7, 6, 9][i]}/10</span>
            </div>
          ))}
        </div>
      </section>

      {events.length > 0 && (
        <section className="landing-section">
          <h2>Competitions</h2>
          <div className="grid grid-2">
            {events.map((ev) => (
              <div key={ev.id} className="card">
                <div className="card-title">
                  <h3 style={{ margin: 0 }}>{ev.name}</h3>
                  <StatusBadge status={ev.status} />
                </div>
                <p className="muted">{ev.description}</p>
                {ev.status === 'open' && (
                  <p className="small">
                    Submission deadline: <strong>{formatDate(ev.deadline)}</strong>
                  </p>
                )}
                {ev.status === 'open' ? (
                  <Link to="/register" className="btn btn-primary btn-sm">
                    Submit your pitch
                  </Link>
                ) : (
                  <Link to={`/results/${ev.id}`} className="btn btn-light btn-sm">
                    View results
                  </Link>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="landing-section">
        <h2>How it works</h2>
        <div className="grid grid-4 steps">
          {[
            ['1', 'Create event', 'The organiser sets up the event, criteria, rounds and judges with a step-by-step wizard.'],
            ['2', 'Submit pitch', 'Teams sign up and describe their problem, solution and impact, and attach their pitch deck.'],
            ['3', 'Score', 'Judges score each pitch, one criterion at a time, with comments. Scores lock after submitting.'],
            ['4', 'Results', 'Scores are averaged, teams are ranked and promoted to the next round, and winners are published.'],
          ].map(([n, title, text]) => (
            <div key={n} className="card step-card">
              <span className="step-num">{n}</span>
              <h3>{title}</h3>
              <p className="muted small">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <div className="alert alert-info">
          <strong>Note:</strong> This website is an academic prototype developed to support pitch evaluation in a
          KASITDA-related programme context. It is not an official KASITDA system.
        </div>
      </section>
    </div>
  );
}
