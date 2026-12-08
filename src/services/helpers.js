export const USERNAME_DOMAIN = import.meta.env.VITE_USERNAME_DOMAIN || 'pitchevaluator.app';

export const USERNAME_PATTERN = /^[a-z0-9._]{3,30}$/;

export function normaliseUsername(value) {
  return (value || '').trim().toLowerCase();
}

export function usernameToEmail(username, suffix = '') {
  return `${normaliseUsername(username)}${suffix}@${USERNAME_DOMAIN}`;
}

const WORDS = ['Kano', 'Pitch', 'Idea', 'Star', 'Smart', 'Bright', 'Sahel', 'Gold', 'Rise', 'Green'];

export function generatePassword() {
  const word = WORDS[Math.floor(Math.random() * WORDS.length)];
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  return `${word}-${digits}`;
}

export function makeId(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

export function toDate(value) {
  if (!value) return null;
  if (value.toDate) return value.toDate();
  if (value instanceof Date) return value;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDate(value, withTime = false) {
  const d = toDate(value);
  if (!d) return '—';
  return d.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

export function isPastDate(dateString) {
  if (!dateString) return false;
  const end = new Date(`${dateString}T23:59:59`);
  return end.getTime() < Date.now();
}

export function friendlyError(err) {
  const code = err?.code || '';
  const map = {
    'auth/invalid-credential': 'Wrong username or password.',
    'auth/wrong-password': 'Wrong username or password.',
    'auth/user-not-found': 'Wrong username or password.',
    'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
    'auth/weak-password': 'Password must be at least 6 characters.',
    'auth/email-already-in-use': 'That username is already taken.',
    'auth/network-request-failed': 'No internet connection. Please check your network.',
    'auth/requires-recent-login': 'Please log out and log in again, then retry.',
    'permission-denied': 'You do not have permission to do that.',
    unavailable: 'Cannot reach the server. Please check your internet connection.',
  };
  return map[code] || err?.message || 'Something went wrong. Please try again.';
}

export function downloadCsv(filename, rows) {
  const escape = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = rows.map((r) => r.map(escape).join(',')).join('\n');
  // BOM so Excel opens UTF-8 correctly
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}
