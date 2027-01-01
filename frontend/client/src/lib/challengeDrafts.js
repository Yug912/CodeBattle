/**
 * Challenge editor drafts, saved in this browser (localStorage) per user and per challenge
 * ("new" for a challenge that isn't created yet). { form, savedAt }.
 */
const key = (userId, slug) => `cb_challenge_draft:${userId ?? 'anon'}:${slug ?? 'new'}`;

export const challengeDrafts = {
  load(userId, slug) {
    try {
      const raw = localStorage.getItem(key(userId, slug));
      const d = raw && JSON.parse(raw);
      return d?.form ? d : null;
    } catch {
      return null;
    }
  },
  save(userId, slug, form) {
    try {
      const savedAt = new Date().toISOString();
      localStorage.setItem(key(userId, slug), JSON.stringify({ form, savedAt }));
      return savedAt;
    } catch {
      return null; // quota / private mode
    }
  },
  clear(userId, slug) {
    try { localStorage.removeItem(key(userId, slug)); } catch { /* ignore */ }
  },
};
