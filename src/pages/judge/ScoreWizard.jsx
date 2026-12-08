import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import Wizard from '../../components/Wizard';
import Loading from '../../components/Loading';
import ScoreSlider from '../../components/ScoreSlider';
import PitchDetails from '../../components/PitchDetails';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { getEvent } from '../../services/data';
import { judgesForPitch, maxTotal } from '../../services/scoring';
import { loadJudgeWork } from '../../services/judgeData';
import { formatDate, friendlyError } from '../../services/helpers';
import { logAction } from '../../services/log';

const MODE_KEY = 'pe-score-mode';

export default function ScoreWizard() {
  const { eventId, roundId, pitchId } = useParams();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const evalId = `${eventId}_${roundId}_${pitchId}_${profile.uid}`;

  const [event, setEvent] = useState(null);
  const [pitch, setPitch] = useState(null);
  const [scores, setScores] = useState({});
  const [overall, setOverall] = useState('');
  const [existing, setExisting] = useState(null);
  const [problem, setProblem] = useState('');
  const [mode, setMode] = useState(() => localStorage.getItem(MODE_KEY) || 'wizard');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState('');
  const [submitted, setSubmitted] = useState(null);
  const [onePageError, setOnePageError] = useState('');
  const loaded = useRef(false);

  useEffect(() => {
    (async () => {
      loaded.current = false;
      setSubmitted(null);
      const [ev, pSnap, eSnap] = await Promise.all([
        getEvent(eventId),
        getDoc(doc(db, 'pitches', pitchId)),
        getDoc(doc(db, 'evaluations', evalId)),
      ]);
      if (!ev || !pSnap.exists()) {
        setProblem('This pitch could not be found.');
        return;
      }
      const round = ev.rounds.find((r) => r.id === roundId);
      const e = eSnap.exists() ? eSnap.data() : null;
      if (!round || !judgesForPitch(round, pitchId).includes(profile.uid)) {
        if (!e) {
          setProblem('This pitch is not assigned to you.');
          return;
        }
      }
      setEvent(ev);
      setPitch({ id: pSnap.id, ...pSnap.data() });
      setExisting(e);
      setScores(e?.scores || {});
      setOverall(e?.overallComment || '');
      loaded.current = true;
    })().catch((err) => setProblem(friendlyError(err)));
  }, [eventId, roundId, pitchId, evalId, profile.uid]);

  if (problem) {
    return (
      <div className="confirm-screen card">
        <div className="confirm-icon">🚫</div>
        <p>{problem}</p>
        <Link to="/judge" className="btn btn-primary">
          Back to my pitches
        </Link>
      </div>
    );
  }
  if (!event || !pitch) return <Loading />;

  const round = event.rounds.find((r) => r.id === roundId);
  const criteria = event.criteria;
  const max = maxTotal(criteria);
  const total = criteria.reduce((s, c) => s + Number(scores[c.id]?.score ?? 0), 0);
  const locked = existing?.status === 'submitted';
  const roundOpen = round?.status === 'scoring' && event.status === 'judging';

  const setScore = (cid, patch) => setScores((s) => ({ ...s, [cid]: { score: null, remark: '', ...s[cid], ...patch } }));
  const missing = criteria.filter((c) => scores[c.id]?.score === undefined || scores[c.id]?.score === null);

  const payload = (status) => ({
    eventId,
    roundId,
    pitchId,
    judgeId: profile.uid,
    scores,
    overallComment: overall.trim(),
    total,
    maxTotal: max,
    status,
    updatedAt: serverTimestamp(),
    ...(status === 'submitted' ? { submittedAt: serverTimestamp() } : {}),
    ...(existing?.reopenedCount ? { reopenedCount: existing.reopenedCount } : {}),
  });

  const saveDraft = async () => {
    if (!loaded.current || locked || !roundOpen) return;
    try {
      await setDoc(doc(db, 'evaluations', evalId), payload('draft'));
      setExisting((e) => ({ ...(e || {}), status: 'draft' }));
      setSaved('Draft saved');
      setTimeout(() => setSaved(''), 1500);
    } catch {
      /* draft saving is best-effort */
    }
  };

  const submit = async () => {
    if (missing.length) throw new Error(`Please score ${missing.map((c) => c.name).join(', ')} before submitting.`);
    setBusy(true);
    try {
      await setDoc(doc(db, 'evaluations', evalId), payload('submitted'));
      await logAction(profile, existing?.reopenedCount ? 'Re-submitted a score' : 'Submitted a score', `${pitch.teamName} — ${round.name} — ${total}/${max}`);
      const { work } = await loadJudgeWork(profile.uid);
      const next = work
        .flatMap((w) => w.items.filter((i) => i.state !== 'done').map((i) => ({ ...i, event: w.event, round: w.round })))
        .find((i) => i.pitch.id !== pitchId);
      setSubmitted({ next });
    } catch (err) {
      throw new Error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (m) => {
    setMode(m);
    localStorage.setItem(MODE_KEY, m);
  };

  // ---------- Confirmation after submit ----------
  if (submitted) {
    const { next } = submitted;
    return (
      <div className="confirm-screen card">
        <div className="confirm-icon">✅</div>
        <h1>Score saved</h1>
        <p>
          Your score for <strong>{pitch.teamName}</strong> is <strong>{total} / {max}</strong>. It is now locked.
        </p>
        <div className="btn-row" style={{ justifyContent: 'center' }}>
          {next && (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={() => navigate(`/judge/score/${next.event.id}/${next.round.id}/${next.pitch.id}`)}
            >
              Next pitch → {next.pitch.teamName}
            </button>
          )}
          <Link to="/judge" className="btn btn-light btn-lg">
            Back to my pitches
          </Link>
        </div>
      </div>
    );
  }

  const header = (
    <>
      <Link to="/judge" className="back-link">
        ← My pitches
      </Link>
      <div className="page-head">
        <div>
          <h1>{pitch.teamName}</h1>
          <p>
            {pitch.title} · {event.name} · {round?.name}
          </p>
        </div>
        {locked ? (
          <StatusBadge status="locked" label="Submitted & locked" />
        ) : roundOpen ? (
          <div className="btn-row" style={{ margin: 0 }}>
            <button type="button" className={`chip ${mode === 'wizard' ? 'chip-on' : ''}`} onClick={() => switchMode('wizard')}>
              Step by step
            </button>
            <button type="button" className={`chip ${mode === 'page' ? 'chip-on' : ''}`} onClick={() => switchMode('page')}>
              All on one page
            </button>
          </div>
        ) : null}
      </div>
    </>
  );

  // ---------- Locked / read-only view ----------
  if (locked || !roundOpen) {
    return (
      <>
        {header}
        {!locked && <div className="alert alert-warning">Scoring for this round is closed.</div>}
        {locked && (
          <div className="alert alert-info">
            Submitted {formatDate(existing.submittedAt, true)}. Scores are locked. If you need to change something, ask the administrator to reopen it.
          </div>
        )}
        <div className="card">
          <ScoreSummary criteria={criteria} scores={scores} overall={overall} total={total} max={max} />
        </div>
        <div className="card">
          <PitchDetails pitch={pitch} />
        </div>
      </>
    );
  }

  // ---------- All-on-one-page view ----------
  if (mode === 'page') {
    return (
      <>
        {header}
        <div className="grid grid-2" style={{ alignItems: 'start' }}>
          <div className="card">
            <PitchDetails pitch={pitch} />
          </div>
          <div>
            {criteria.map((c, i) => (
              <div key={c.id} className="card">
                <h3 style={{ marginTop: 0 }}>
                  {i + 1}. {c.name}
                </h3>
                <p className="muted small">{c.description}</p>
                <ScoreSlider criterion={c} value={scores[c.id]?.score} onChange={(v) => setScore(c.id, { score: v })} />
                <div className="field" style={{ marginTop: 12, marginBottom: 0 }}>
                  <input
                    type="text"
                    placeholder="Remark (optional)"
                    value={scores[c.id]?.remark || ''}
                    onChange={(e) => setScore(c.id, { remark: e.target.value })}
                    onBlur={saveDraft}
                  />
                </div>
              </div>
            ))}
            <div className="card">
              <div className="field">
                <label htmlFor="overall">Overall comment</label>
                <textarea id="overall" value={overall} onChange={(e) => setOverall(e.target.value)} onBlur={saveDraft} placeholder="Strengths, weaknesses, advice for the team…" />
              </div>
              <p>
                <strong>
                  Total: {total} / {max}
                </strong>
              </p>
              {onePageError && <div className="alert alert-error">{onePageError}</div>}
              <div className="btn-row">
                <button type="button" className="btn btn-light" onClick={saveDraft}>
                  Save draft
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => {
                    setOnePageError('');
                    submit().catch((e) => setOnePageError(e.message));
                  }}
                >
                  {busy ? 'Submitting…' : 'Submit score'}
                </button>
              </div>
              {saved && <p className="small muted">{saved}</p>}
            </div>
          </div>
        </div>
      </>
    );
  }

  // ---------- Step-by-step wizard ----------
  const steps = [
    {
      title: 'Read pitch',
      render: () => (
        <>
          <PitchDetails pitch={pitch} />
          <p className="muted small">Next, you will score {criteria.length} criteria one at a time.</p>
        </>
      ),
    },
    ...criteria.map((c, i) => ({
      title: c.name,
      validate: () => (scores[c.id]?.score === undefined || scores[c.id]?.score === null ? `Please give a score for ${c.name}.` : null),
      render: () => (
        <>
          <p className="muted small" style={{ marginTop: 0 }}>
            Criterion {i + 1} of {criteria.length}
          </p>
          <h2 style={{ marginBottom: 4 }}>{c.name}</h2>
          <p className="muted">{c.description}</p>
          <ScoreSlider criterion={c} value={scores[c.id]?.score} onChange={(v) => setScore(c.id, { score: v })} />
          <div className="field" style={{ marginTop: 18 }}>
            <label htmlFor={`remark-${c.id}`}>Remark (optional)</label>
            <input
              id={`remark-${c.id}`}
              type="text"
              value={scores[c.id]?.remark || ''}
              onChange={(e) => setScore(c.id, { remark: e.target.value })}
              placeholder={`Why did you give this score for ${c.name.toLowerCase()}?`}
            />
          </div>
        </>
      ),
    })),
    {
      title: 'Comment',
      render: () => (
        <>
          <h2>Overall comment</h2>
          <div className="field">
            <label htmlFor="overall">What should the team know?</label>
            <textarea id="overall" value={overall} onChange={(e) => setOverall(e.target.value)} placeholder="Strengths, weaknesses, advice for the team…" />
            <p className="help">Optional, but very helpful for the team.</p>
          </div>
        </>
      ),
    },
    {
      title: 'Review',
      render: ({ goTo }) => (
        <>
          <h2>Review and submit</h2>
          <ScoreSummary criteria={criteria} scores={scores} overall={overall} total={total} max={max} onEdit={(i) => goTo(i + 1)} />
          <div className="alert alert-warning small">After you submit, your score is locked and cannot be changed.</div>
        </>
      ),
    },
  ];

  return (
    <>
      {header}
      <Wizard steps={steps} onFinish={submit} finishLabel="Submit score" busy={busy} onStepChange={saveDraft} />
      {saved && <p className="small muted" style={{ textAlign: 'center' }}>{saved}</p>}
    </>
  );
}

function ScoreSummary({ criteria, scores, overall, total, max, onEdit }) {
  return (
    <>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Criterion</th>
              <th className="num">Score</th>
              <th>Remark</th>
              {onEdit && <th />}
            </tr>
          </thead>
          <tbody>
            {criteria.map((c, i) => (
              <tr key={c.id}>
                <td>{c.name}</td>
                <td className="num">
                  <strong>{scores[c.id]?.score ?? '—'}</strong> / {c.max}
                </td>
                <td className="small">{scores[c.id]?.remark || '—'}</td>
                {onEdit && (
                  <td>
                    <button type="button" className="link-btn" onClick={() => onEdit(i)}>
                      Edit
                    </button>
                  </td>
                )}
              </tr>
            ))}
            <tr>
              <td>
                <strong>Total</strong>
              </td>
              <td className="num">
                <strong>
                  {total} / {max}
                </strong>
              </td>
              <td colSpan={onEdit ? 2 : 1} />
            </tr>
          </tbody>
        </table>
      </div>
      {overall && (
        <p>
          <strong>Overall comment:</strong> {overall}
        </p>
      )}
    </>
  );
}
