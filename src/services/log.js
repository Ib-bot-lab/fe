import { addDoc, collection, serverTimestamp, writeBatch, doc } from 'firebase/firestore';
import { db } from '../firebase';

/** Records an important action in the audit log. Never blocks the main action. */
export async function logAction(profile, action, details = '') {
  try {
    await addDoc(collection(db, 'auditLogs'), {
      userId: profile?.uid || null,
      userName: profile?.name || 'Unknown',
      role: profile?.role || null,
      action,
      details,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log failed', err);
  }
}

/** Sends an in-app notification to one or more users. */
export async function notify(fromUid, userIds, message, link = '') {
  const ids = [...new Set((userIds || []).filter(Boolean))];
  if (!ids.length) return;
  try {
    for (let i = 0; i < ids.length; i += 400) {
      const batch = writeBatch(db);
      ids.slice(i, i + 400).forEach((userId) => {
        batch.set(doc(collection(db, 'notifications')), {
          userId,
          fromUid,
          message,
          link,
          read: false,
          createdAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }
  } catch (err) {
    console.warn('Notification failed', err);
  }
}
