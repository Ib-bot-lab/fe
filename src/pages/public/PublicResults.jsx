import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import Loading from '../../components/Loading';
import StatusBadge from '../../components/StatusBadge';
import LeaderboardTable from '../../components/LeaderboardTable';

export default function PublicResults() {
  const { eventId } = useParams();
  const [event, setEvent] = useState(null);
  const [boards, setBoards] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'events', eventId));
        if (!snap.exists()) return;
        const ev = { id: snap.id, ...snap.data() };
        setEvent(ev);
        const published = (ev.rounds || []).filter((r) => r.status === 'completed');
        const results = await Promise.all(
          published.map((r) => getDoc(doc(db, 'leaderboards', `${eventId}_${r.id}`)))
        );
        setBoards(results.filter((s) => s.exists()).map((s) => s.data()).reverse());
      } finally {
        setLoading(false);
      }
    })();
  }, [eventId]);

  if (loading) return <Loading />;
  if (!event) {
    return (
      <div className="empty">
        <p>Event not found.</p>
        <Link to="/">Go home</Link>
      </div>
    );
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{event.name}</h1>
          <p>{event.description}</p>
        </div>
        <StatusBadge status={event.status} />
      </div>

      {boards.length === 0 && <div className="card empty">No results have been published yet.</div>}

      {boards.map((b) => (
        <div key={b.roundId} className="card">
          <h2 className="card-title">
            {b.roundName} results <span className="muted small">{b.rows.length} teams</span>
          </h2>
          <LeaderboardTable rows={b.rows} maxTotal={b.maxTotal} isFinal={b.isFinal} />
        </div>
      ))}
    </>
  );
}
