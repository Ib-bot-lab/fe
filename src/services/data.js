import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';

const withId = (d) => ({ id: d.id, ...d.data() });

export async function getEvent(eventId) {
  const snap = await getDoc(doc(db, 'events', eventId));
  return snap.exists() ? withId(snap) : null;
}

export async function listEvents() {
  const snap = await getDocs(collection(db, 'events'));
  return snap.docs.map(withId).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
}

export async function listPitches(eventId) {
  const snap = await getDocs(query(collection(db, 'pitches'), where('eventId', '==', eventId)));
  return snap.docs.map(withId);
}

export async function listAllPitches() {
  const snap = await getDocs(collection(db, 'pitches'));
  return snap.docs.map(withId);
}

export async function listEvaluations(eventId) {
  const snap = await getDocs(query(collection(db, 'evaluations'), where('eventId', '==', eventId)));
  return snap.docs.map(withId);
}

export async function listUsers(role) {
  const q = role ? query(collection(db, 'users'), where('role', '==', role)) : collection(db, 'users');
  const snap = await getDocs(q);
  return snap.docs.map(withId).filter((u) => u.active !== false || !u.replacedBy);
}

export function currentRound(event) {
  if (!event?.rounds?.length) return null;
  return event.rounds[event.currentRound ?? 0] || null;
}

export function isFinalRound(event, roundIndex) {
  return roundIndex === (event?.rounds?.length || 1) - 1;
}

export function nameMap(users) {
  const m = {};
  users.forEach((u) => (m[u.uid || u.id] = u.name));
  return m;
}
