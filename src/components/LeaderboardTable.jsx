import StatusBadge from './StatusBadge';

const MEDALS = { 1: '🥇', 2: '🥈', 3: '🥉' };

export default function LeaderboardTable({ rows, maxTotal, isFinal, extraColumn }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Rank</th>
            <th>Team</th>
            <th>Pitch</th>
            <th className="num">Average</th>
            <th>Outcome</th>
            {extraColumn && <th>{extraColumn.title}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.pitchId} className={r.qualified === false && !isFinal ? 'row-out' : ''}>
              <td>
                {isFinal && MEDALS[r.rank] ? <span className="rank-medal">{MEDALS[r.rank]}</span> : null} {r.rank}
              </td>
              <td>
                <strong>{r.teamName}</strong>
              </td>
              <td>{r.title}</td>
              <td className="num">
                {r.average} / {maxTotal}
              </td>
              <td>
                {isFinal ? (
                  r.rank <= 3 ? <StatusBadge status="winner" label={`Winner #${r.rank}`} /> : <StatusBadge status="done" label="Finalist" />
                ) : r.qualified ? (
                  <StatusBadge status="qualified" />
                ) : (
                  <StatusBadge status="eliminated" />
                )}
              </td>
              {extraColumn && <td>{extraColumn.render(r)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
