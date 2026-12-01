/**
 * Faqat user username qidiruvi.
 * Katta search (searchAlgorithm / searchIdentity) ga ulanmaydi.
 *
 * Tartib: to'liq mos > boshidan mos > ichida bor > harf farqi kamroq.
 * 1–2 harfda faqat boshidan mos. O'xshashlik 3 harfdan.
 */

const FUZZY_MIN = 3;
const EXACT_SCORE = 1000;
const PREFIX_BASE = 800;
const CONTAINS_BASE = 600;
const FUZZY_BASE = 400;

const normalizeLookupQuery = (raw) =>
  String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '');

const levenshtein = (a, b) => {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, index) => index);
  for (let i = 1; i <= m; i += 1) {
    const next = [i];
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      next[j] = Math.min(prev[j] + 1, next[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = next;
  }
  return prev[n];
};

const usernameScore = (query, username) => {
  if (!query || !username) return 0;
  if (username === query) return EXACT_SCORE;
  if (username.startsWith(query)) {
    return PREFIX_BASE - Math.min(120, Math.max(username.length - query.length, 0));
  }
  if (query.length < FUZZY_MIN) return 0;
  if (username.includes(query)) {
    return CONTAINS_BASE - Math.min(120, Math.abs(username.length - query.length));
  }
  const distance = levenshtein(query, username);
  const limit = Math.max(2, Math.round(query.length * 0.45));
  if (distance > limit) return 0;
  return FUZZY_BASE - distance * 50 - Math.abs(username.length - query.length);
};

const rankLookupUsers = (users, rawQuery) => {
  const query = normalizeLookupQuery(rawQuery);
  if (!query) return [];
  const scored = [];
  for (const user of Array.isArray(users) ? users : []) {
    const username = normalizeLookupQuery(user?.usernameNormalized || user?.username);
    const score = usernameScore(query, username);
    if (score > 0) scored.push({ user, score, username });
  }
  scored.sort((a, b) => b.score - a.score || a.username.localeCompare(b.username));
  return scored.map((row) => row.user);
};

module.exports = {
  FUZZY_MIN,
  normalizeLookupQuery,
  usernameScore,
  rankLookupUsers,
};
