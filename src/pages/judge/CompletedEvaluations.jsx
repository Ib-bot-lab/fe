import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Loading from '../../components/Loading';
import { useAuth } from '../../context/AuthContext';
import { loadJudgeWork } from '../../services/judgeData';
import { evaluationTotal, maxTotal } from '../../services/scoring';
import { formatDate } from '../../services/helpers';
import { listPitches } from '../../services/data';

export default function CompletedEvaluations() {
  const { profile } = useAuth();
  const [rows, setRows] = useState(null);

  useEffect(() => {
    (async () => {
      const { evaluations, events } = await loadJudgeWork(profile.uid);
      const submitted = evaluations.filter((e) => e.status === 'submitted');
      const pitchCache = {};
      const out = [];
      for (const e of submitted) {
        const ev = events.find((x) => x.id === e.eventId);
        if (!ev) continue;
        if (!pitchCache[ev.id]) pitchCache[ev.id] = await listPitches(ev.id).catch(() => []);
        const pitch = pitchCache[ev.id].find((p) => p.id === e.pitchId);
        const round = ev.rounds.find((r) => r.id === e.roundId);
        out.push({ e, ev, pitch, round, total: evaluationTotal(e, ev.criteria), max: maxTotal(ev.criteria) });
      }
      out.sort((a, b) => (b.e.submittedAt?.seconds || 0) - (a.e.submittedAt?.seconds || 0));
      setRows(out);
    })().catch(() => setRows([]));
  }, [profile.uid]);

  if (!rows) return <Loading />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>My completed scores</h1>
          <p>Submitted scores are locked. Ask the administrator if you need to correct one.</p>
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="card empty">You have not submitted any scores yet.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Team</th>
                <th>Event · Round</th>
                <th className="num">Your total</th>
                <th>Submitted</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ e, ev, pitch, round, total, max }) => (
                <tr key={e.id}>
                  <td>
                    <strong>{pitch?.teamName || 'Pitch'}</strong>
                    <br />
                    <span className="small muted">{pitch?.title}</span>
                  </td>
                  <td>
                    {ev.name} · {round?.name}
                  </td>
                  <td className="num">
                    {total} / {max}
                  </td>
                  <td>{formatDate(e.submittedAt, true)}</td>
                  <td>
                    <Link to={`/judge/score/${ev.id}/${e.roundId}/${e.pitchId}`} className="btn btn-light btn-sm">
                      View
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
