/** Editor drafts in localStorage (Day 3), keyed per scope (practice or roomId), problem, and language. */
const key = (scope, slug, lang) => `cb_draft:${scope}:${slug}:${lang}`;

export const drafts = {
  load(scope, slug, lang) {
    try { return localStorage.getItem(key(scope, slug, lang)); } catch { return null; }
  },
  save(scope, slug, lang, code) {
    try { localStorage.setItem(key(scope, slug, lang), code); } catch { /* quota / private mode */ }
  },
  clear(scope, slug, lang) {
    try { localStorage.removeItem(key(scope, slug, lang)); } catch { /* ignore */ }
  },
  lastLanguage: {
    get: () => { try { return localStorage.getItem('cb_lang'); } catch { return null; } },
    set: (l) => { try { localStorage.setItem('cb_lang', l); } catch { /* ignore */ } },
  },
};
