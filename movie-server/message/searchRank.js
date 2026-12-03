'use strict';

const MIN_QUERY = 2;
const EXACT = 1000;
const PREFIX = 800;

const escapeRegex = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const normalizeText = (raw) =>
  String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

const normalizeHandle = (raw) =>
  String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '');

const prefixScore = (query, value, normalize) => {
  const q = normalize(query);
  const v = normalize(value);
  if (q.length < MIN_QUERY || !v) return 0;
  if (v === q) return EXACT;
  if (v.startsWith(q)) return PREFIX - Math.min(v.length - q.length, 200);
  return 0;
};

const textScore = (query, value) => prefixScore(query, value, normalizeText);
const handleScore = (query, value) => prefixScore(query, value, normalizeHandle);

const pickLangName = (name, lang) => {
  if (name && typeof name === 'object') {
    const key = lang === 'ru' ? 'ru' : 'uz';
    return String(name[key] || name.uz || name.ru || '').trim();
  }
  return String(name || '').trim();
};

module.exports = {
  MIN_QUERY,
  escapeRegex,
  normalizeText,
  normalizeHandle,
  textScore,
  handleScore,
  pickLangName,
};
