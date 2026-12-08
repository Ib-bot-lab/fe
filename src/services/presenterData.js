import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';

export async function listMyPitches(uid) {
  const snap = await getDocs(query(collection(db, 'pitches'), where('presenterId', '==', uid)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listMyResults(uid) {
  const snap = await getDocs(
    query(collection(db, 'results'), where('presenterId', '==', uid), where('visibleToPresenter', '==', true))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/** Steps for the presenter's progress tracker. */
export function trackerSteps(pitch, event) {
  const steps = [{ label: 'Submitted', state: pitch.status === 'submitted' ? 'done' : 'current' }];
  const passed = pitch.roundsPassed || 0;
  event.rounds.forEach((r, i) => {
    let state = '';
    if (i < passed) state = 'done';
    else if (i === passed) {
      if (pitch.outcome === 'eliminated') state = 'failed';
      else if (event.status === 'judging' && event.currentRound === i) state = 'current';
    }
    steps.push({ label: r.name, state });
  });
  const finished = ['winner', 'finalist'].includes(pitch.outcome);
  steps.push({ label: 'Results', state: finished ? 'done' : '' });
  return steps;
}

export function outcomeText(pitch, event) {
  if (pitch.outcome === 'winner') return `🏆 Winner #${pitch.finalRank}!`;
  if (pitch.outcome === 'finalist') return `Finalist — ranked #${pitch.finalRank}`;
  if (pitch.outcome === 'eliminated') return `Not selected after the ${event.rounds[pitch.roundsPassed || 0]?.name}`;
  if (event.status === 'open') return 'Submitted — waiting for judging to start';
  if (event.status === 'judging') {
    const r = event.rounds[event.currentRound];
    return (pitch.roundsPassed || 0) >= event.currentRound ? `In the ${r?.name} — being scored` : 'Waiting';
  }
  return '';
}
