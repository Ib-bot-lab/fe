import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { doc, getDoc, increment, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import Loading from '../../components/Loading';
import PitchDetails from '../../components/PitchDetails';
import StatusBadge from '../../components/StatusBadge';
import ConfirmDialog from '../../components/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { getEvent, listEvaluations, listUsers, nameMap } from '../../services/data';
import { evaluationTotal, judgesForPitch, maxTotal } from '../../services/scoring';
import { formatDate, friendlyError } from '../../services/helpers';
import { logAction, notify } from '../../services/log';

export default function PitchDetailAdmin() {
  const { pitchId } = useParams();
  const { profile } = useAuth();
  const [pitch, setPitch] = useState(null);
  const [event, setEvent] = useState(null);
  const [evals, setEvals] = useState([]);
  const [names, setNames] = useState({});
  const [reopen, setReopen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const snap = await getDoc(doc(db, 'pitches', pitchId));
    if (!snap.exists()) return;
    const p = { id: snap.id, ...snap.data() };
    const [ev, es, us] = await Promise.all([getEvent(p.eventId), listEvaluations(p.eventId), listUsers()]);
    setPitch(p);
    setEvent(ev);
    setEvals(es.filter((e) => e.pitchId === pitchId));
    setNames(nameMap(us));
  }, [pitchId]);

  useEffect(() => {
    load();
  }, [load]);

  if (!pitch || !event) return <Loading />;

  const max = maxTotal(event.criteria);
  const rounds = event.rounds.filter((r) => (r.pitchIds || []).includes(pitchId));

  const doReopen = async () => {
    setBusy(true);
    try {
      await updateDoc(doc(db, 'evaluations', reopen.id), { status: 'draft', reopenedCount: increment(1) });
      await logAction(profile, 'Reopened a score', `${names[reopen.judgeId]} → ${pitch.teamName}`);
      await notify(
        profile.uid,
        [reopen.judgeId],
        `The administrator reopened your score for "${pitch.teamName}". Please review it and submit again.`,
        `/judge/score/${event.id}/${reopen.roundId}/${pitchId}`
      );
      setMsg(`Score reopened. ${names[reopen.judgeId]} has been asked to review it.`);
      setReopen(null);
      load();
    } catch (err) {
      setMsg(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Link to={`/admin/events/${event.id}`} className="back-link">
        ← {event.name}
      </Link>
      {msg && <div className="alert alert-info">{msg}</div>}
      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <PitchDetails pitch={pitch} />
          <p className="small muted">
            Presenter: {pitch.presenterName} {pitch.contactPhone ? `· ${pitch.contactPhone}` : ''} · Submitted {formatDate(pitch.submittedAt, true)}
          </p>
        </div>

        <div>
          {rounds.length === 0 && <div className="card empty">This pitch has not entered judging yet.</div>}
          {rounds.map((r) => {
            const expected = judgesForPitch(r, pitchId);
            const roundEvals = evals.filter((e) => e.roundId === r.id);
            const judgeIds = [...new Set([...expected, ...roundEvals.map((e) => e.judgeId)])];
            return (
              <div key={r.id} className="card">
                <div className="card-title">
                  <h2 style={{ margin: 0 }}>{r.name}</h2>
                  <StatusBadge status={r.status} />
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Criterion</th>
                        {judgeIds.map((j) => (
                          <th key={j} className="num">
                            {names[j] || 'Judge'}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {event.criteria.map((c) => (
                        <tr key={c.id}>
                          <td>
                            {c.name} <span className="muted small">/{c.max}</span>
                          </td>
                          {judgeIds.map((j) => {
                            const e = roundEvals.find((x) => x.judgeId === j);
                            const s = e?.scores?.[c.id];
                            return (
                              <td key={j} className="num" title={s?.remark || ''}>
                                {s?.score ?? '—'}
                                {s?.remark ? ' 💬' : ''}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                      <tr>
                        <td>
                          <strong>Total</strong> <span className="muted small">/{max}</span>
                        </td>
                        {judgeIds.map((j) => {
                          const e = roundEvals.find((x) => x.judgeId === j);
                          return (
                            <td key={j} className="num">
                              <strong>{e ? evaluationTotal(e, event.criteria) : '—'}</strong>
                            </td>
                          );
                        })}
                      </tr>
                      <tr>
                        <td>Status</td>
                        {judgeIds.map((j) => {
                          const e = roundEvals.find((x) => x.judgeId === j);
                          return (
                            <td key={j} className="num">
                              {!e ? (
                                <StatusBadge status="pending" label="Not started" />
                              ) : e.status === 'submitted' ? (
                                <>
                                  <StatusBadge status="locked" />
                                  {r.status === 'scoring' && (
                                    <div style={{ marginTop: 6 }}>
                                      <button type="button" className="btn btn-light btn-sm" onClick={() => setReopen(e)}>
                                        Reopen
                                      </button>
                                    </div>
                                  )}
                                </>
                              ) : (
                                <StatusBadge status="draft" label="In progress" />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    </tbody>
                  </table>
                </div>
                {roundEvals.some((e) => e.overallComment) && (
                  <>
                    <h3>Comments</h3>
                    {roundEvals
                      .filter((e) => e.overallComment)
                      .map((e) => (
                        <p key={e.id} className="small">
                          <strong>{names[e.judgeId]}:</strong> {e.overallComment}
                        </p>
                      ))}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {reopen && (
        <ConfirmDialog
          title="Reopen this score?"
          message={`${names[reopen.judgeId]} will be able to change their score for "${pitch.teamName}" and must submit it again. This is recorded in the audit log.`}
          confirmLabel="Reopen score"
          busy={busy}
          onConfirm={doReopen}
          onCancel={() => setReopen(null)}
        />
      )}
    </>
  );
}
