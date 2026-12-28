// Small text helpers. Lengths are counted in characters, not UTF-16 units, so emoji count as one.

export const length = (s) => [...s].length;

export const clip = (s, max) => (s.length <= max ? s : [...s].slice(0, max).join(''));

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);

/** The readable part of any error (BotApiError keeps it in .description). */
export const errText = (e) => String(e?.description || e?.message || e);
