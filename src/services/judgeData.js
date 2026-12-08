import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { listPitches } from './data';
import { judgesForPitch } from './scoring';

/** Everything a judge needs: their events, the pitches assigned to them, and their own scores. */
export async function loadJudgeWork(uid) {
  const [evSnap, evalSnap] = await Promise.all([
    getDocs(query(collection(db, 'events'), where('judgeIds', 'array-contains', uid))),
    getDocs(query(collection(db, 'evaluations'), where('judgeId', '==', uid))),
  ]);
  const events = evSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const evaluations = evalSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  const work = [];
  for (const ev of events) {
    if (ev.status !== 'judging') {
      work.push({ event: ev, round: null, items: [] });
      continue;
    }
    const round = ev.rounds[ev.currentRound];
    if (!(round.judgeIds || []).includes(uid)) {
      work.push({ event: ev, round, items: [], notInRound: true });
      continue;
    }
    const pitches = await listPitches(ev.id);
    const items = pitches
      .filter((p) => (round.pitchIds || []).includes(p.id) && judgesForPitch(round, p.id).includes(uid))
      .map((p) => {
        const evaluation = evaluations.find((e) => e.pitchId === p.id && e.roundId === round.id);
        return { pitch: p, evaluation, state: evaluation?.status === 'submitted' ? 'done' : evaluation ? 'draft' : 'pending' };
      })
      .sort((a, b) => a.pitch.teamName.localeCompare(b.pitch.teamName));
    work.push({ event: ev, round, items });
  }
  return { work, evaluations, events };
}
