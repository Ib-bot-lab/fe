import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  writeBatch,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { auth, secondaryAuth, db } from '../firebase';
import { normaliseUsername, usernameToEmail, USERNAME_PATTERN, generatePassword } from './helpers';

export function validateUsername(username) {
  const u = normaliseUsername(username);
  if (!USERNAME_PATTERN.test(u)) {
    return 'Username must be 3–30 characters: small letters, numbers, dots or underscores only.';
  }
  return null;
}

export async function isUsernameTaken(username) {
  const snap = await getDoc(doc(db, 'usernames', normaliseUsername(username)));
  return snap.exists();
}

/** Logs a user in with username + password. */
export async function loginWithUsername(username, password) {
  const u = normaliseUsername(username);
  const lookup = await getDoc(doc(db, 'usernames', u));
  if (!lookup.exists()) {
    const err = new Error('Wrong username or password.');
    err.code = 'auth/invalid-credential';
    throw err;
  }
  const { authEmail } = lookup.data();
  const cred = await signInWithEmailAndPassword(auth, authEmail, password);
  const profile = await getDoc(doc(db, 'users', cred.user.uid));
  if (!profile.exists() || profile.data().active === false) {
    await signOut(auth);
    throw new Error('This account has been turned off. Please contact the administrator.');
  }
  return profile.data();
}

/** Presenter self sign-up. */
export async function registerPresenter({ name, username, phone, password }) {
  const u = normaliseUsername(username);
  const problem = validateUsername(u);
  if (problem) throw new Error(problem);
  if (await isUsernameTaken(u)) throw new Error('That username is already taken. Try another one.');

  const authEmail = usernameToEmail(u);
  const cred = await createUserWithEmailAndPassword(auth, authEmail, password);
  const uid = cred.user.uid;

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid), {
    uid,
    name: name.trim(),
    username: u,
    phone: phone?.trim() || '',
    role: 'presenter',
    active: true,
    mustChangePassword: false,
    authEmail,
    consentAt: serverTimestamp(),
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'usernames', u), { uid, authEmail });
  await batch.commit();
  return uid;
}

/** First-time setup: the very first user becomes the administrator. */
export async function registerFirstAdmin({ name, username, password, orgName, logoUrl }) {
  const u = normaliseUsername(username);
  const problem = validateUsername(u);
  if (problem) throw new Error(problem);

  const authEmail = usernameToEmail(u);
  const cred = await createUserWithEmailAndPassword(auth, authEmail, password);
  const uid = cred.user.uid;

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid), {
    uid,
    name: name.trim(),
    username: u,
    phone: '',
    role: 'admin',
    active: true,
    mustChangePassword: false,
    authEmail,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'usernames', u), { uid, authEmail });
  batch.set(doc(db, 'settings', 'app'), {
    orgName: orgName.trim(),
    logoUrl: logoUrl || '',
    adminIds: [uid],
    setupDone: true,
    createdAt: serverTimestamp(),
  });
  await batch.commit();
  return uid;
}

/** Picks a free username based on the person's name, e.g. "musa.judge". */
export async function suggestUsername(name, role) {
  const first = (name || 'user')
    .toLowerCase()
    .replace(/^(dr|engr|mr|mrs|ms|prof|alh|hajiya|mal)\.?\s+/i, '')
    .split(/\s+/)[0]
    .replace(/[^a-z0-9]/g, '') || 'user';
  const base = `${first}.${role}`;
  let candidate = base;
  let n = 2;
  while (await isUsernameTaken(candidate)) {
    candidate = `${base}${n}`;
    n += 1;
  }
  return candidate;
}

/**
 * Admin creates an account (judge or admin). Uses the hidden secondary
 * Firebase connection so the admin stays logged in. Returns the login details
 * so they can be shown ONCE to the admin.
 */
export async function createAccountByAdmin({ name, phone, role, username }) {
  const u = normaliseUsername(username || (await suggestUsername(name, role)));
  const problem = validateUsername(u);
  if (problem) throw new Error(problem);
  if (await isUsernameTaken(u)) throw new Error('That username is already taken.');

  const password = generatePassword();
  const authEmail = usernameToEmail(u);
  const cred = await createUserWithEmailAndPassword(secondaryAuth, authEmail, password);
  const uid = cred.user.uid;
  await signOut(secondaryAuth);

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid), {
    uid,
    name: name.trim(),
    username: u,
    phone: phone?.trim() || '',
    role,
    active: true,
    mustChangePassword: true,
    authEmail,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'usernames', u), { uid, authEmail });
  await batch.commit();

  if (role === 'admin') {
    const settingsRef = doc(db, 'settings', 'app');
    const settings = await getDoc(settingsRef);
    const adminIds = settings.data()?.adminIds || [];
    await updateDoc(settingsRef, { adminIds: [...new Set([...adminIds, uid])] });
  }

  return { uid, username: u, password, name: name.trim(), role };
}

/**
 * Admin "reset password" without email or a server.
 * Firebase does not let one user change another user's password from the
 * browser, so we create a fresh login for the same username, move the
 * person's data to it, and turn the old login off.
 */
export async function resetLoginByAdmin(oldProfile) {
  const password = generatePassword();
  const authEmail = usernameToEmail(oldProfile.username, `.r${Date.now().toString(36)}`);
  const cred = await createUserWithEmailAndPassword(secondaryAuth, authEmail, password);
  const newUid = cred.user.uid;
  await signOut(secondaryAuth);
  const oldUid = oldProfile.uid;

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', newUid), {
    ...oldProfile,
    uid: newUid,
    authEmail,
    active: true,
    mustChangePassword: true,
    previousUid: oldUid,
    resetAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', oldUid), { active: false, replacedBy: newUid });
  batch.set(doc(db, 'usernames', oldProfile.username), { uid: newUid, authEmail });
  await batch.commit();

  await migrateUserReferences(oldUid, newUid);

  if (oldProfile.role === 'admin') {
    const settingsRef = doc(db, 'settings', 'app');
    const settings = await getDoc(settingsRef);
    const adminIds = (settings.data()?.adminIds || []).map((id) => (id === oldUid ? newUid : id));
    await updateDoc(settingsRef, { adminIds });
  }

  return { uid: newUid, username: oldProfile.username, password, name: oldProfile.name, role: oldProfile.role };
}

async function migrateUserReferences(oldUid, newUid) {
  const swap = (list) => (list || []).map((id) => (id === oldUid ? newUid : id));

  // Events: judge lists and round assignments
  const events = await getDocs(collection(db, 'events'));
  for (const ev of events.docs) {
    const data = ev.data();
    const touches =
      (data.judgeIds || []).includes(oldUid) ||
      (data.rounds || []).some((r) => (r.judgeIds || []).includes(oldUid));
    if (!touches) continue;
    const rounds = (data.rounds || []).map((r) => {
      const assignments = {};
      Object.entries(r.assignments || {}).forEach(([pid, ids]) => (assignments[pid] = swap(ids)));
      return { ...r, judgeIds: swap(r.judgeIds), assignments };
    });
    await updateDoc(ev.ref, { judgeIds: swap(data.judgeIds), rounds });
  }

  // Evaluations: id contains the judge id, so copy to a new id
  const evals = await getDocs(query(collection(db, 'evaluations'), where('judgeId', '==', oldUid)));
  for (const e of evals.docs) {
    const d = e.data();
    const batch = writeBatch(db);
    batch.set(doc(db, 'evaluations', `${d.eventId}_${d.roundId}_${d.pitchId}_${newUid}`), { ...d, judgeId: newUid });
    batch.delete(e.ref);
    await batch.commit();
  }

  // Pitches and results owned by a presenter
  for (const name of ['pitches', 'results']) {
    const snap = await getDocs(query(collection(db, name), where('presenterId', '==', oldUid)));
    for (const d of snap.docs) await updateDoc(d.ref, { presenterId: newUid });
  }
}

/** User changes their own password (also used for the forced first-login change). */
export async function changeOwnPassword(currentPassword, newPassword) {
  const user = auth.currentUser;
  if (!user) throw new Error('Please log in again.');
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
  await updateDoc(doc(db, 'users', user.uid), { mustChangePassword: false });
}
