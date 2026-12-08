import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase';
import Wizard from '../../components/Wizard';
import Loading from '../../components/Loading';
import LeaderboardTable from '../../components/LeaderboardTable';
import { useAuth } from '../../context/AuthContext';
import { getEvent, listPitches, listEvaluations, listUsers, nameMap } from '../../services/data';
import { computeRoundResults, maxTotal, hasTieAtCutoff, evaluationTotal } from '../../services/scoring';
import { friendlyError } from '../../services/helpers';
import { logAction, notify } from '../../services/log';

export default function PublishWizard() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [event, setEvent] = useState(null);
  const [rows, setRows] = useState([]);
  const [names, setNames] = useState({});
  const [qualified, setQualified] = useState([]);
  const [ackIncomplete, setAckIncomplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    (async () => {
      const ev = await getEvent(eventId);
      if (!ev || ev.status !== 'judging') {
        navigate(`/admin/events/${eventId}`);
        return;
      }
      const round = ev.rounds[ev.currentRound];
      const [ps, es, js] = await Promise.all([listPitches(eventId), listEvaluations(eventId), listUsers('judge')]);
      const roundPitches = ps.filter((p) => (round.pitchIds || []).includes(p.id));
      const result = computeRoundResults({ pitches: roundPitches, evaluations: es, round, criteria: ev.criteria });
      setEvent(ev);
      setRows(result);
      setNames(nameMap(js));
      setQualified(result.slice(0, round.advanceCount || 0).map((r) => r.pitchId));
    })();
  }, [eventId, navigate]);

  const max = useMemo(() => (event ? maxTotal(event.criteria) : 0), [event]);

  if (!event) return <Loading />;

  const roundIdx = event.currentRound;
  const round = event.rounds[roundIdx];
  const isFinal = roundIdx === event.rounds.length - 1;
  const nextRound = event.rounds[roundIdx + 1];
  const incomplete = rows.filter((r) => !r.complete);
  const flagged = rows.filter((r) => r.disagreement);
  const totalExpected = rows.reduce((s, r) => s + r.expectedCount, 0);
  const totalDone = rows.reduce((s, r) => s + Math.min(r.submittedCount, r.expectedCount), 0);

  const toggleQualified = (pid) =>
    setQualified((q) => (q.includes(pid) ? q.filter((x) => x !== pid) : [...q, pid]));

  const selectTop = (n) => setQualified(rows.slice(0, n).map((r) => r.pitchId));

  if (done) {
    return (
      <div className="confirm-screen card">
        <div className="confirm-icon">🎉</div>
        <h1>{isFinal ? 'Winners published!' : `${round.name} results published`}</h1>
        <p>
          {isFinal
            ? 'Presenters have been notified and the public results page is updated.'
            : `${qualified.length} teams go through to the ${nextRound.name}. Teams and judges have been notified.`}
        </p>
        <div className="btn-row" style={{ justifyContent: 'center' }}>
          <Link to={`/admin/events/${eventId}`} className="btn btn-primary">
            Back to event
          </Link>
          <Link to={`/results/${eventId}`} className="btn btn-light">
            View public results
          </Link>
        </div>
      </div>
    );
  }

  const previewRows = rows.map((r) => ({ ...r, qualified: isFinal ? true : qualified.includes(r.pitchId) }));

  const steps = [
    {
      title: 'Progress',
      validate: () => {
        if (!rows.length) return 'There are no pitches in this round.';
        if (totalDone === 0) return 'No scores have been submitted yet.';
        if (incomplete.length && !ackIncomplete) return 'Some pitches are missing scores. Tick the box to continue anyway, or wait for the judges.';
        return null;
      },
      render: () => (
        <>
          <h2>Step 1: Check scoring progress</h2>
          <div className="grid grid-3" style={{ marginBottom: 16 }}>
            <div className="stat">
              <div className="stat-value">{rows.length}</div>
              <div className="stat-label">Pitches in {round.name}</div>
            </div>
            <div className="stat">
              <div className="stat-value">
                {totalDone}/{totalExpected}
              </div>
              <div className="stat-label">Scores submitted</div>
            </div>
            <div className="stat">
              <div className="stat-value">{totalExpected ? Math.round((totalDone / totalExpected) * 100) : 0}%</div>
              <div className="stat-label">Complete</div>
            </div>
          </div>
          {incomplete.length === 0 ? (
            <div className="alert alert-success">✅ Every judge has scored every pitch.</div>
          ) : (
            <>
              <div className="alert alert-warning">⚠️ {incomplete.length} pitch(es) are still missing scores:</div>
              <ul>
                {incomplete.map((r) => (
                  <li key={r.pitchId}>
                    <strong>{r.teamName}</strong> — {r.submittedCount} of {r.expectedCount} judges
                  </li>
                ))}
              </ul>
              <label className="checkbox">
                <input type="checkbox" checked={ackIncomplete} onChange={(e) => setAckIncomplete(e.target.checked)} />
                <span>Continue anyway — use the scores that have been submitted.</span>
              </label>
            </>
          )}
        </>
      ),
    },
    {
      title: 'Disagreements',
      render: () => (
        <>
          <h2>Step 2: Check big disagreements</h2>
          <p className="muted">
            A pitch is flagged when its judges’ totals differ by more than 30% of the maximum score ({Math.round(max * 0.3)} points).
          </p>
          {flagged.length === 0 ? (
            <div className="alert alert-success">✅ No big disagreements between judges.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Team</th>
                    <th>Judges’ totals</th>
                    <th className="num">Gap</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {flagged.map((r) => (
                    <tr key={r.pitchId} className="row-flag">
                      <td>
                        <strong>{r.teamName}</strong>
                      </td>
                      <td>
                        {r.evaluations.map((e) => `${names[e.judgeId] || 'Judge'}: ${evaluationTotal(e, event.criteria)}`).join(' · ')}
                      </td>
                      <td className="num">{r.spread}</td>
                      <td>
                        <Link to={`/admin/pitches/${r.pitchId}`} className="btn btn-light btn-sm" target="_blank">
                          Review / reopen
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="small muted">
            If a judge made a mistake, open the pitch, reopen that judge’s score, and ask them to correct it. Then start
            this wizard again.
          </p>
        </>
      ),
    },
    {
      title: isFinal ? 'Winners' : 'Choose qualifiers',
      validate: () => (!isFinal && !qualified.length ? 'Choose at least one team to go through.' : null),
      render: () => (
        <>
          <h2>Step 3: {isFinal ? 'Preview the final ranking' : `Who goes through to the ${nextRound.name}?`}</h2>
          {!isFinal && (
            <>
              <div className="btn-row">
                <span style={{ alignSelf: 'center' }}>Select top:</span>
                {[...new Set([round.advanceCount, 3, 5, 8, 10, 20].filter((n) => n && n <= rows.length))]
                  .sort((a, b) => a - b)
                  .map((n) => (
                    <button key={n} type="button" className={`chip ${qualified.length === n ? 'chip-on' : ''}`} onClick={() => selectTop(n)}>
                      Top {n}
                    </button>
                  ))}
              </div>
              <p>
                <strong>{qualified.length}</strong> team(s) selected. The plan was top {round.advanceCount}. You can also tick teams by hand.
              </p>
              {hasTieAtCutoff(rows, qualified.length) && (
                <div className="alert alert-warning">
                  ⚠️ Tie at the cut-off line: teams ranked {qualified.length} and {qualified.length + 1} have the same average. Decide whether to include both.
                </div>
              )}
            </>
          )}
          <LeaderboardTable
            rows={previewRows}
            maxTotal={max}
            isFinal={isFinal}
            extraColumn={
              isFinal
                ? null
                : {
                    title: 'Go through?',
                    render: (r) => (
                      <input
                        type="checkbox"
                        aria-label={`Qualify ${r.teamName}`}
                        checked={qualified.includes(r.pitchId)}
                        onChange={() => toggleQualified(r.pitchId)}
                      />
                    ),
                  }
            }
          />
        </>
      ),
    },
    {
      title: 'Publish',
      render: () => (
        <>
          <h2>Step 4: Publish</h2>
          <p>When you publish:</p>
          <ul>
            <li>The {round.name} is marked as finished and judges can no longer change scores in it.</li>
            {isFinal ? (
              <li>
                <strong>The top 3 teams are announced as winners</strong> on the public results page.
              </li>
            ) : (
              <>
                <li>
                  <strong>{qualified.length} teams</strong> go through to the {nextRound.name}, and judging of the {nextRound.name} starts.
                </li>
                <li>{rows.length - qualified.length} teams are marked “Not selected”.</li>
              </>
            )}
            <li>Every team gets a notification.</li>
            {event.settings?.showResults && <li>Teams can see their scores and judges’ comments.</li>}
          </ul>
          <div className="alert alert-warning">This cannot be undone.</div>
        </>
      ),
    },
  ];

  const publish = async () => {
    setBusy(true);
    try {
      const qualifiedSet = new Set(isFinal ? rows.map((r) => r.pitchId) : qualified);
      const anonymous = event.settings?.anonymousJudges !== false;
      const ops = [];

      rows.forEach((r) => {
        const judgeOrder = r.evaluations.map((e) => e.judgeId);
        const comments = r.evaluations.map((e) => ({
          judge: anonymous ? `Judge ${judgeOrder.indexOf(e.judgeId) + 1}` : names[e.judgeId] || 'Judge',
          overall: e.overallComment || '',
          remarks: event.criteria
            .map((c) => ({ criterion: c.name, remark: e.scores?.[c.id]?.remark || '' }))
            .filter((x) => x.remark),
        }));
        const isQualified = qualifiedSet.has(r.pitchId);
        ops.push([
          'set',
          doc(db, 'results', `${eventId}_${round.id}_${r.pitchId}`),
          {
            eventId,
            eventName: event.name,
            roundId: round.id,
            roundName: round.name,
            roundIndex: roundIdx,
            isFinal,
            pitchId: r.pitchId,
            presenterId: r.presenterId,
            teamName: r.teamName,
            title: r.title,
            rank: r.rank,
            totalTeams: rows.length,
            average: r.average,
            maxTotal: max,
            perCriterion: event.criteria.map((c) => ({ id: c.id, name: c.name, max: c.max, average: r.perCriterion[c.id] })),
            judgesCount: r.submittedCount,
            comments,
            qualified: isFinal ? null : isQualified,
            visibleToPresenter: Boolean(event.settings?.showResults),
            publishedAt: serverTimestamp(),
          },
        ]);

        let pitchPatch;
        if (isFinal) {
          pitchPatch = { roundsPassed: event.rounds.length, outcome: r.rank <= 3 ? 'winner' : 'finalist', finalRank: r.rank };
        } else if (isQualified) {
          pitchPatch = { roundsPassed: roundIdx + 1, outcome: 'active' };
        } else {
          pitchPatch = { roundsPassed: roundIdx, outcome: 'eliminated' };
        }
        ops.push(['update', doc(db, 'pitches', r.pitchId), pitchPatch]);
      });

      ops.push([
        'set',
        doc(db, 'leaderboards', `${eventId}_${round.id}`),
        {
          eventId,
          eventName: event.name,
          roundId: round.id,
          roundName: round.name,
          isFinal,
          maxTotal: max,
          rows: rows.map((r) => ({
            pitchId: r.pitchId,
            rank: r.rank,
            teamName: r.teamName,
            title: r.title,
            average: r.average,
            qualified: isFinal ? true : qualifiedSet.has(r.pitchId),
          })),
          publishedAt: serverTimestamp(),
        },
      ]);

      const rounds = event.rounds.map((r, i) => {
        if (i === roundIdx) return { ...r, status: 'completed', qualifiedIds: isFinal ? [] : [...qualifiedSet], publishedAt: new Date().toISOString() };
        if (!isFinal && i === roundIdx + 1) return { ...r, status: 'scoring', pitchIds: [...qualifiedSet], startedAt: new Date().toISOString() };
        return r;
      });
      ops.push([
        'update',
        doc(db, 'events', eventId),
        isFinal
          ? { rounds, status: 'completed', winners: rows.filter((r) => r.rank <= 3).map((r) => r.pitchId), updatedAt: serverTimestamp() }
          : { rounds, currentRound: roundIdx + 1, updatedAt: serverTimestamp() },
      ]);

      for (let i = 0; i < ops.length; i += 450) {
        const batch = writeBatch(db);
        ops.slice(i, i + 450).forEach(([kind, ref, data]) => (kind === 'set' ? batch.set(ref, data) : batch.update(ref, data)));
        await batch.commit();
      }

      await logAction(
        profile,
        isFinal ? 'Published final results' : `Published ${round.name} results`,
        `${event.name}${isFinal ? '' : ` — ${qualifiedSet.size} teams qualified`}`
      );

      // Notifications
      for (const r of rows) {
        let message;
        if (isFinal) message = r.rank <= 3 ? `🏆 Congratulations! "${r.teamName}" is winner #${r.rank} of ${event.name}!` : `Final results for ${event.name} are out. "${r.teamName}" finished #${r.rank}. Thank you for taking part!`;
        else if (qualifiedSet.has(r.pitchId)) message = `🎉 Congratulations! "${r.teamName}" is through to the ${nextRound.name} of ${event.name}.`;
        else message = `${round.name} results for ${event.name} are out. "${r.teamName}" was not selected for the next round. Thank you for taking part.`;
        await notify(profile.uid, [r.presenterId], message, `/presenter/results/${r.pitchId}`);
      }
      if (!isFinal) {
        await notify(profile.uid, nextRound.judgeIds, `${qualifiedSet.size} pitches are ready for you to score in the ${nextRound.name} of "${event.name}".`, '/judge');
      }

      setDone(true);
    } catch (err) {
      throw new Error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Link to={`/admin/events/${eventId}`} className="back-link">
        ← {event.name}
      </Link>
      <div className="page-head">
        <div>
          <h1>Publish {round.name} results</h1>
          <p>Check the scores, then publish.</p>
        </div>
      </div>
      <Wizard steps={steps} onFinish={publish} finishLabel={isFinal ? 'Publish winners' : 'Publish & start next round'} busy={busy} />
    </>
  );
}
