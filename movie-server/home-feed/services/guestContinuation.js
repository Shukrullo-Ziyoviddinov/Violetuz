'use strict';

const { createCipheriv, createDecipheriv, createHash, randomBytes } = require('node:crypto');
const { JWT_SECRET } = require('../../config/env');
const { createHttpError } = require('../../utils/errors');

const PREFIX = 'g1.';
const MAX_AGE_MS = 30 * 60 * 1000;
const KEY = createHash('sha256').update(`home-feed-guest-continuation:${JWT_SECRET}`).digest();

const fingerprint = (events, genre, excludeIds) => createHash('sha256')
  .update(JSON.stringify({
    events: events.map(({ m, r, t }) => [m, r, t]),
    genre: String(genre || '').trim(),
    excludeIds: [...new Set(excludeIds.map(String))].sort(),
  }))
  .digest('hex');

const changed = () => createHttpError(409, 'Recommendations changed; refresh recommendations');

function encodeGuestContinuation({ movies, version, fingerprint: input, nowMs }) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', KEY, iv);
  const payload = Buffer.from(JSON.stringify({
    ids: movies.map((row) => String(row.movieId)),
    version,
    input,
    expiresAt: nowMs + MAX_AGE_MS,
  }));
  const encrypted = Buffer.concat([cipher.update(payload), cipher.final()]);
  return `${PREFIX}${Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url')}`;
}

function decodeGuestContinuation(token, input, nowMs) {
  if (typeof token !== 'string' || !token.startsWith(PREFIX) || token.length > 8192) throw changed();
  try {
    const bytes = Buffer.from(token.slice(PREFIX.length), 'base64url');
    if (bytes.length < 29 || bytes.toString('base64url') !== token.slice(PREFIX.length)) throw changed();
    const decipher = createDecipheriv('aes-256-gcm', KEY, bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const payload = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString());
    if (payload.input !== input || !Number.isFinite(payload.expiresAt) || payload.expiresAt <= nowMs ||
      payload.expiresAt > nowMs + MAX_AGE_MS || !Array.isArray(payload.ids) || payload.ids.length > 200 ||
      payload.ids.some((id) => !/^\d+$/.test(id)) || !/^[a-f0-9]{64}$/.test(payload.version)) throw changed();
    return { movies: payload.ids.map((movieId) => ({ movieId })), version: payload.version };
  } catch {
    throw changed();
  }
}

module.exports = { fingerprint, encodeGuestContinuation, decodeGuestContinuation, MAX_AGE_MS };
