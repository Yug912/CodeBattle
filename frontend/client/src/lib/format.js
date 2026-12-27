export const VERDICTS = {
  AC: { label: 'Accepted', cls: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/40' },
  WA: { label: 'Wrong Answer', cls: 'text-rose-400', bg: 'bg-rose-500/10 border-rose-500/40' },
  TLE: { label: 'Time Limit Exceeded', cls: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/40' },
  MLE: { label: 'Memory Limit Exceeded', cls: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/40' },
  RE: { label: 'Runtime Error', cls: 'text-orange-400', bg: 'bg-orange-500/10 border-orange-500/40' },
  CE: { label: 'Compilation Error', cls: 'text-fuchsia-400', bg: 'bg-fuchsia-500/10 border-fuchsia-500/40' },
  OK: { label: 'Finished', cls: 'text-sky-400', bg: 'bg-sky-500/10 border-sky-500/40' },
};

export const DIFFICULTY_CLS = {
  easy: 'text-easy bg-easy/10',
  medium: 'text-medium bg-medium/10',
  hard: 'text-hard bg-hard/10',
};
/** Difficulty as plain coloured text (problem tables) */
export const DIFFICULTY_TEXT = { easy: 'text-easy', medium: 'text-medium', hard: 'text-hard' };

const escapeHtml = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Tiny, safe markdown: escape first, then **bold**, `code`, and paragraphs. */
export function miniMarkdown(src = '') {
  return escapeHtml(src)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/\n/g, '<br/>')}</p>`)
    .join('');
}

const pad = (n) => String(n).padStart(2, '0');

/** Long countdowns: "2d 3h 5m", "1h 05m 09s", "04:59" */
export function formatDuration(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d) return `${d}d ${h}h ${m}m`;
  if (h) return `${h}h ${pad(m)}m ${pad(sec)}s`;
  return `${pad(m)}:${pad(sec)}`;
}

/** Elapsed time from contest start for leaderboards: "1:02:03" or "12:34" */
export function formatElapsed(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

/** Date → value for <input type="datetime-local"> in the viewer's timezone */
export function toLocalInput(date) {
  const d = new Date(date);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export const formatDateTime = (d) =>
  new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function formatClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** plural(1, 'try') → "1 try", plural(3, 'try', 'tries') → "3 tries" */
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
