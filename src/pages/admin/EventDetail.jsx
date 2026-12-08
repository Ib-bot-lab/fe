import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import Loading from '../../components/Loading';
import StatusBadge from '../../components/StatusBadge';
import ConfirmDialog from '../../components/ConfirmDialog';
import LeaderboardTable from '../../components/LeaderboardTable';
import { useAuth } from '../../context/AuthContext';
import { getEvent, listPitches, listEvaluations, listUsers, nameMap } from '../../services/data';
import { computeRoundResults, maxTotal, judgesForPitch } from '../../services/scoring';
import { downloadCsv, formatDate, friendlyError, isPastDate } from '../../services/helpers';
import { logAction, notify } from '../../services/log';

export default function EventDetail() {
  const { eventId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [event, setEvent] = useState(null);
  const [pitches, setPitches] = useState([]);
  const [evaluations, setEvaluations] = useState([]);
  const [judges, setJudges] = useState([]);
  const [boards, setBoards] = useState({});
  const [tab, setTab] = useState('overview');
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(params.get('created') ? 'Event created! Share the home page link so teams can sign up and submit their pitches.' : '');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const ev = await getEvent(eventId);
    if (!ev) {
      navigate('/admin/events');
      return;
    }
    const [ps, es, js] = await Promise.all([listPitches(eventId), listEvaluations(eventId), listUsers('judge')]);
    setEvent(ev);
    setPitches(ps);
    setEvaluations(es);
    setJudges(js);
    const done = ev.rounds.filter((r) => r.status === 'completed');
    const snaps = await Promise.all(done.map((r) => getDoc(doc(db, 'leaderboards', `${eventId}_${r.id}`))));
    const b = {};
    snaps.forEach((s) => s.exists() && (b[s.data().roundId] = s.data()));
    setBoards(b);
  }, [eventId, navigate]);

  useEffect(() => {
    load();
  }, [load]);

  const names = useMemo(() => nameMap(judges), [judges]);

  if (!event) return <Loading />;

  const submitted = pitches.filter((p) => p.status === 'submitted');
  const roundIdx = event.currentRound ?? 0;
  const round = event.rounds[roundIdx];
  const roundPitches = round ? submitted.filter((p) => (round.pitchIds || []).includes(p.id)) : [];
  const liveRows = round ? computeRoundResults({ pitches: roundPitches, evaluations, round, criteria: event.criteria }) : [];
  const expected = liveRows.reduce((s, r) => s + r.expectedCount, 0);
  const doneCount = liveRows.reduce((s, r) => s + Math.min(r.submittedCount, r.expectedCount), 0);
  const pct = expected ? Math.round((doneCount / expected) * 100) : 0;

  const run = async (fn, successMsg) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      setMessage(successMsg);
      setConfirm(null);
      await load();
    } catch (err) {
      setError(friendlyError(err));
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  const startJudging = () =>
    run(async () => {
      const rounds = event.rounds.map((r, i) =>
        i === 0 ? { ...r, status: 'scoring', pitchIds: submitted.map((p) => p.id), startedAt: new Date().toISOString() } : r
      );
      await updateDoc(doc(db, 'events', eventId), { status: 'judging', currentRound: 0, rounds, updatedAt: serverTimestamp() });
      await logAction(profile, 'Closed submissions and started judging', `${event.name} — ${rounds[0].name}`);
      await notify(profile.uid, rounds[0].judgeIds, `${submitted.length} pitches are ready for you to score in "${event.name}" (${rounds[0].name}).`, '/judge');
      await notify(
        profile.uid,
        submitted.map((p) => p.presenterId),
        `Submissions for "${event.name}" are closed. Judging of the ${rounds[0].name} has started.`,
        '/presenter'
      );
    }, 'Submissions closed. Judges can now start scoring.');

  const closeEvent = () =>
    run(async () => {
      await updateDoc(doc(db, 'events', eventId), { status: 'closed', closedAt: serverTimestamp() });
      await logAction(profile, 'Closed event', event.name);
    }, 'Event closed. It is now read-only.');

  const exportCsv = () => {
    const header = ['Round', 'Rank', 'Team', 'Pitch title', 'Average', 'Max', ...event.criteria.map((c) => c.name), 'Judges scored', 'Outcome'];
    const rows = [header];
    event.rounds.forEach((r) => {
      const rp = submitted.filter((p) => (r.pitchIds || []).includes(p.id));
      if (!rp.length) return;
      const res = computeRoundResults({ pitches: rp, evaluations, round: r, criteria: event.criteria });
      const isFinal = r.id === event.rounds[event.rounds.length - 1].id;
      res.forEach((x) => {
        let outcome = r.status === 'completed' ? '' : 'In progress';
        if (r.status === 'completed') {
          if (isFinal) outcome = x.rank <= 3 ? `Winner #${x.rank}` : 'Finalist';
          else outcome = (r.qualifiedIds || []).includes(x.pitchId) ? 'Qualified' : 'Not selected';
        }
        rows.push([r.name, x.rank, x.teamName, x.title, x.average, maxTotal(event.criteria), ...event.criteria.map((c) => x.perCriterion[c.id]), x.submittedCount, outcome]);
      });
    });
    downloadCsv(`${event.name.replace(/[^a-z0-9]+/gi, '-')}-results.csv`, rows);
    logAction(profile, 'Exported results', event.name);
  };

  return (
    <>
      <Link to="/admin/events" className="back-link">
        ← All events
      </Link>
      <div className="page-head">
        <div>
          <h1>{event.name}</h1>
          <p>
            Deadline {formatDate(event.deadline)} · {event.rounds.length} round{event.rounds.length > 1 ? 's' : ''} · {event.judgeIds.length} judges ·{' '}
            {submitted.length} pitches
          </p>
        </div>
        <StatusBadge status={event.status} />
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <NextAction
        event={event}
        submitted={submitted}
        round={round}
        pct={pct}
        onStart={() => setConfirm('start')}
        onClose={() => setConfirm('close')}
        onExport={exportCsv}
      />

      <div className="tabs" role="tablist">
        {[
          ['overview', 'Overview'],
          ['pitches', `Pitches (${submitted.length})`],
          ['judges', 'Judges & assignments'],
          ['results', 'Results'],
        ].map(([k, l]) => (
          <button key={k} type="button" className={`tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>

      {tab === 'overview' && <Overview event={event} names={names} pct={pct} doneCount={doneCount} expected={expected} onExport={exportCsv} />}
      {tab === 'pitches' && <PitchesTab event={event} pitches={pitches} />}
      {tab === 'judges' && <JudgesTab event={event} judges={judges} pitches={submitted} profile={profile} onSaved={load} />}
      {tab === 'results' && (
        <ResultsTab event={event} boards={boards} liveRows={liveRows} round={round} names={names} />
      )}

      {confirm === 'start' && (
        <ConfirmDialog
          title="Close submissions and start judging?"
          message={`${submitted.length} submitted pitch${submitted.length === 1 ? '' : 'es'} will go into the ${event.rounds[0].name}. Presenters will no longer be able to submit or edit pitches.`}
          confirmLabel="Start judging"
          busy={busy}
          onConfirm={startJudging}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm === 'close' && (
        <ConfirmDialog
          title="Close this event?"
          message="The event becomes read-only. Results stay visible. You can archive or delete its data later in Settings."
          confirmLabel="Close event"
          busy={busy}
          onConfirm={closeEvent}
          onCancel={() => setConfirm(null)}
        />
      )}
    </>
  );
}

function NextAction({ event, submitted, round, pct, onStart, onClose, onExport }) {
  if (event.status === 'open') {
    const past = isPastDate(event.deadline);
    return (
      <div className="next-action">
        <p>
          {past
            ? `⏰ The submission deadline has passed. ${submitted.length} pitches received.`
            : `📥 Accepting pitches until ${formatDate(event.deadline)}. ${submitted.length} received so far.`}
        </p>
        <div className="btn-row" style={{ margin: 0 }}>
          <Link to={`/admin/events/${event.id}/edit`} className="btn btn-light">
            Edit event
          </Link>
          <button type="button" className="btn btn-primary" onClick={onStart} disabled={!submitted.length}>
            Close submissions & start judging
          </button>
        </div>
      </div>
    );
  }
  if (event.status === 'judging' && round) {
    return (
      <div className="next-action">
        <p>
          ⚖️ {round.name}: {pct}% scored
        </p>
        <Link to={`/admin/events/${event.id}/publish`} className="btn btn-primary">
          Review & publish {round.name} results →
        </Link>
      </div>
    );
  }
  if (event.status === 'completed') {
    return (
      <div className="next-action">
        <p>🏆 Winners published.</p>
        <div className="btn-row" style={{ margin: 0 }}>
          <button type="button" className="btn btn-light" onClick={onExport}>
            Download Excel (CSV)
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Close event
          </button>
        </div>
      </div>
    );
  }
  return null;
}

function Overview({ event, names, pct, doneCount, expected, onExport }) {
  return (
    <div className="grid grid-2">
      <div className="card">
        <h2 className="card-title">Details</h2>
        <dl>
          <div className="detail">
            <dt>Description</dt>
            <dd>{event.description || '—'}</dd>
          </div>
          <div className="detail">
            <dt>Dates</dt>
            <dd>
              Opens {formatDate(event.startDate)} · Deadline {formatDate(event.deadline)} · Ends {formatDate(event.endDate)}
            </dd>
          </div>
          <div className="detail">
            <dt>Settings</dt>
            <dd>
              Presenters see feedback: {event.settings?.showResults ? 'Yes' : 'No'} · Judges anonymous:{' '}
              {event.settings?.anonymousJudges ? 'Yes' : 'No'}
            </dd>
          </div>
          <div className="detail">
            <dt>Public results page</dt>
            <dd>
              <Link to={`/results/${event.id}`}>{`${window.location.origin}/results/${event.id}`}</Link>
            </dd>
          </div>
        </dl>
        <button type="button" className="btn btn-light btn-sm" onClick={onExport}>
          Download Excel (CSV)
        </button>
      </div>

      <div className="card">
        <h2 className="card-title">Rounds</h2>
        <ul className="list">
          {event.rounds.map((r, i) => (
            <li key={r.id} className="list-item">
              <div>
                <h3>
                  {i + 1}. {r.name}
                </h3>
                <span className="muted small">
                  {r.date ? formatDate(r.date) : 'No date'} · {r.judgeIds?.length || 0} judges ·{' '}
                  {i < event.rounds.length - 1 ? `top ${r.advanceCount} go through` : 'winners'}
                </span>
                {r.status === 'scoring' && (
                  <div style={{ marginTop: 6 }}>
                    <div className="bar">
                      <div className="bar-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="small muted">
                      {doneCount} of {expected} scores submitted
                    </span>
                  </div>
                )}
              </div>
              <StatusBadge status={r.status} />
            </li>
          ))}
        </ul>
      </div>

      <div className="card">
        <h2 className="card-title">Criteria · total {maxTotal(event.criteria)}</h2>
        <ul className="list">
          {event.criteria.map((c) => (
            <li key={c.id} className="list-item">
              <div>
                <strong>{c.name}</strong>
                <br />
                <span className="muted small">{c.description}</span>
              </div>
              <span className="badge">max {c.max}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="card">
        <h2 className="card-title">Judges</h2>
        <ul className="list">
          {event.judgeIds.map((id) => (
            <li key={id} className="list-item">
              {names[id] || 'Unknown'}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function PitchesTab({ event, pitches }) {
  const [search, setSearch] = useState('');
  const filtered = pitches.filter((p) =>
    `${p.teamName} ${p.title} ${p.presenterName}`.toLowerCase().includes(search.toLowerCase())
  );
  const stage = (p) => {
    if (p.status !== 'submitted') return <StatusBadge status="draft" />;
    if (p.outcome === 'winner') return <StatusBadge status="winner" label={`Winner #${p.finalRank}`} />;
    if (p.outcome === 'finalist') return <StatusBadge status="done" label="Finalist" />;
    if (p.outcome === 'eliminated') return <StatusBadge status="eliminated" label={`Out after ${event.rounds[p.roundsPassed]?.name || 'round'}`} />;
    const passed = p.roundsPassed || 0;
    if (event.status === 'open') return <StatusBadge status="submitted" />;
    return <StatusBadge status="scoring" label={`In ${event.rounds[passed]?.name || 'judging'}`} />;
  };

  if (!pitches.length) return <div className="card empty">No pitches submitted yet.</div>;

  return (
    <>
      <div className="field" style={{ maxWidth: 360 }}>
        <input type="search" placeholder="Search team or title…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Team</th>
              <th>Pitch title</th>
              <th>Presenter</th>
              <th>Submitted</th>
              <th>Stage</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => (
              <tr key={p.id}>
                <td>
                  <strong>{p.teamName}</strong>
                </td>
                <td>{p.title}</td>
                <td>{p.presenterName}</td>
                <td>{formatDate(p.submittedAt)}</td>
                <td>{stage(p)}</td>
                <td>
                  <Link to={`/admin/pitches/${p.id}`} className="btn btn-light btn-sm">
                    View
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function JudgesTab({ event, judges, pitches, profile, onSaved }) {
  const editable = event.rounds.map((r) => r.status !== 'completed');
  const [rounds, setRounds] = useState(() => event.rounds.map((r) => ({ ...r, assignments: { ...(r.assignments || {}) } })));
  const [eventJudges, setEventJudges] = useState(event.judgeIds);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const activeJudges = judges.filter((j) => j.active !== false);
  const nameOf = (id) => judges.find((j) => (j.uid || j.id) === id)?.name || 'Unknown';

  const setRound = (i, patch) => setRounds((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  const toggleEventJudge = (uid) => {
    const on = eventJudges.includes(uid);
    setEventJudges(on ? eventJudges.filter((j) => j !== uid) : [...eventJudges, uid]);
    setRounds((rs) =>
      rs.map((r, i) =>
        !editable[i] ? r : { ...r, judgeIds: on ? (r.judgeIds || []).filter((j) => j !== uid) : [...new Set([...(r.judgeIds || []), uid])] }
      )
    );
  };

  const toggleRoundJudge = (i, uid) => {
    const r = rounds[i];
    const list = r.judgeIds || [];
    setRound(i, { judgeIds: list.includes(uid) ? list.filter((j) => j !== uid) : [...list, uid] });
  };

  const toggleAssignment = (i, pitchId, uid) => {
    const r = rounds[i];
    const list = r.assignments[pitchId] || [];
    setRound(i, {
      assignments: { ...r.assignments, [pitchId]: list.includes(uid) ? list.filter((j) => j !== uid) : [...list, uid] },
    });
  };

  const save = async () => {
    if (rounds.some((r, i) => editable[i] && !(r.judgeIds || []).length)) {
      setMsg('Every round needs at least one judge.');
      return;
    }
    setBusy(true);
    setMsg('');
    try {
      const added = eventJudges.filter((j) => !event.judgeIds.includes(j));
      await updateDoc(doc(db, 'events', event.id), { rounds, judgeIds: eventJudges, updatedAt: serverTimestamp() });
      await logAction(profile, 'Updated judges and assignments', event.name);
      if (added.length) await notify(profile.uid, added, `You have been added as a judge for "${event.name}".`, '/judge');
      setMsg('Saved.');
      onSaved();
    } catch (err) {
      setMsg(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="card">
        <h2 className="card-title">Judges for this event</h2>
        {activeJudges.length === 0 && (
          <p className="muted">
            No judge accounts yet. <Link to="/admin/users">Create judges</Link>
          </p>
        )}
        <div className="grid grid-3">
          {activeJudges.map((j) => {
            const uid = j.uid || j.id;
            return (
              <label key={uid} className={`select-card ${eventJudges.includes(uid) ? 'on' : ''}`} style={{ marginBottom: 0 }}>
                <input type="checkbox" checked={eventJudges.includes(uid)} onChange={() => toggleEventJudge(uid)} disabled={event.status === 'closed'} />
                <span>
                  <strong>{j.name}</strong>
                  <br />
                  <span className="muted small">{j.username}</span>
                </span>
              </label>
            );
          })}
        </div>
      </div>

      {rounds.map((r, i) => {
        const roundPitches = r.status === 'upcoming' ? [] : pitches.filter((p) => (r.pitchIds || []).includes(p.id));
        return (
          <div key={r.id} className="card">
            <div className="card-title">
              <h2 style={{ margin: 0 }}>
                {i + 1}. {r.name}
              </h2>
              <StatusBadge status={r.status} />
            </div>
            {!editable[i] ? (
              <p className="muted">This round is finished. Judges: {(r.judgeIds || []).map(nameOf).join(', ')}</p>
            ) : (
              <>
                <p className="field-label">Judges in this round</p>
                <div className="btn-row" style={{ marginTop: 0 }}>
                  {eventJudges.map((uid) => (
                    <button
                      key={uid}
                      type="button"
                      className={`chip ${(r.judgeIds || []).includes(uid) ? 'chip-on' : ''}`}
                      onClick={() => toggleRoundJudge(i, uid)}
                    >
                      {nameOf(uid)}
                    </button>
                  ))}
                </div>
                <p className="field-label">Who scores which pitch?</p>
                <label className="checkbox">
                  <input type="radio" name={`mode-${r.id}`} checked={r.assignmentMode !== 'custom'} onChange={() => setRound(i, { assignmentMode: 'all' })} />
                  <span>All judges in this round score every pitch (recommended)</span>
                </label>
                <label className="checkbox" style={{ marginTop: 6 }}>
                  <input type="radio" name={`mode-${r.id}`} checked={r.assignmentMode === 'custom'} onChange={() => setRound(i, { assignmentMode: 'custom' })} />
                  <span>Choose judges for each pitch</span>
                </label>
                {r.assignmentMode === 'custom' && (
                  roundPitches.length === 0 ? (
                    <p className="muted small">Pitches appear here when this round starts.</p>
                  ) : (
                    <div className="table-wrap" style={{ marginTop: 12 }}>
                      <table>
                        <thead>
                          <tr>
                            <th>Pitch</th>
                            {(r.judgeIds || []).map((uid) => (
                              <th key={uid}>{nameOf(uid)}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {roundPitches.map((p) => (
                            <tr key={p.id}>
                              <td>{p.teamName}</td>
                              {(r.judgeIds || []).map((uid) => (
                                <td key={uid}>
                                  <input
                                    type="checkbox"
                                    checked={judgesForPitch(r, p.id).includes(uid)}
                                    onChange={() => toggleAssignment(i, p.id, uid)}
                                  />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                )}
              </>
            )}
          </div>
        );
      })}

      {msg && <div className={`alert ${msg === 'Saved.' ? 'alert-success' : 'alert-error'}`}>{msg}</div>}
      {event.status !== 'closed' && (
        <div className="btn-row right">
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
            {busy ? 'Saving…' : 'Save judges & assignments'}
          </button>
        </div>
      )}
    </>
  );
}

function ResultsTab({ event, boards, liveRows, round }) {
  const max = maxTotal(event.criteria);
  const completed = event.rounds.filter((r) => boards[r.id]).reverse();
  return (
    <>
      {event.status === 'judging' && round && (
        <div className="card">
          <h2 className="card-title">
            {round.name} — live scores <span className="badge badge-scoring">Not published</span>
          </h2>
          {liveRows.length === 0 ? (
            <p className="muted">No pitches in this round.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Team</th>
                    <th className="num">Average</th>
                    <th className="num">Scored</th>
                    <th>Check</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {liveRows.map((r) => (
                    <tr key={r.pitchId} className={r.disagreement ? 'row-flag' : ''}>
                      <td>{r.submittedCount ? r.rank : '—'}</td>
                      <td>
                        <strong>{r.teamName}</strong>
                        <br />
                        <span className="small muted">{r.title}</span>
                      </td>
                      <td className="num">
                        {r.average} / {max}
                      </td>
                      <td className="num">
                        {r.submittedCount}/{r.expectedCount}
                      </td>
                      <td>{r.disagreement ? '⚠️ Judges disagree' : r.complete ? '✓' : 'Waiting'}</td>
                      <td>
                        <Link to={`/admin/pitches/${r.pitchId}`} className="btn btn-light btn-sm">
                          Scores
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {completed.map((r) => (
        <div key={r.id} className="card">
          <h2 className="card-title">{r.name} — published</h2>
          <LeaderboardTable rows={boards[r.id].rows} maxTotal={boards[r.id].maxTotal} isFinal={boards[r.id].isFinal} />
        </div>
      ))}
      {!completed.length && event.status !== 'judging' && <div className="card empty">No results yet.</div>}
    </>
  );
}
