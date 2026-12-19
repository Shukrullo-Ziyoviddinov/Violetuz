/**
 * Login "Siz uchun".
 * userId faqat auth sessiyadan keladi.
 * Natija home_feed_cache ga yoziladi. Bo'lim tavsiya jadvaliga emas.
 *
 * @module home-feed/services/loginFeed.service
 */

'use strict';

const { homeFeedWeights } = require('../config/homeFeedWeights');
const { buildHomeFeed } = require('../rank/buildFeed');
const {
  listHomeFeedCache,
  replaceHomeFeedCache,
} = require('../repositories/homeFeedCache.repository');
const { sliceFeedPage } = require('./feedPage');
const { parseUserId } = require('../repositories/parseUserId');
const { hasPreferenceChangesSince } = require('../repositories/preferenceChanges.read');
const { tryAcquireJobLock, renewJobLock, releaseJobLock } = require('../../recommendation/repositories/jobLock.repository');
const { createHttpError } = require('../../utils/errors');

const refreshInFlight = new Map();
const REFRESH_LOCK_TTL_MS = 10 * 60 * 1000;

/**
 * @param {Date|string|number|null|undefined} value
 * @returns {number|null}
 */
const toEpochMs = (value) => {
  if (!value) return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
};

const completeCache = (cached) => {
  if (!cached.length) return false;
  const generatedMs = toEpochMs(cached[0]?.generatedAt);
  const { batchId, batchSize } = cached[0];
  return generatedMs != null && cached.every((row, index) =>
    row.position === index + 1 && row.batchId === batchId &&
    row.batchSize === batchSize && toEpochMs(row.generatedAt) === generatedMs
  ) && (batchSize == null || batchSize === cached.length);
};

const cachedFeed = (rows) => ({
  movies: rows.map(({ generatedAt, batchId, batchSize, ...row }) => row),
  source: 'cache',
});

const isFresh = async (uid, cached, nowMs) => {
  if (!completeCache(cached)) return false;
  const stamp = toEpochMs(cached[0].generatedAt);
  const age = nowMs - stamp;
  if (age >= homeFeedWeights.precomputeIntervalMs) return false;
  if (age < homeFeedWeights.minPersonalRefreshIntervalMs) return true;
  try {
    return !(await hasPreferenceChangesSince(uid, new Date(stamp)));
  } catch (error) {
    // A temporary failure in the freshness check must not invalidate an
    // otherwise complete and unexpired cache. The next request checks again.
    console.error('[home-feed] preference freshness check failed:', error?.message || error);
    return true;
  }
};

const loadOrRefreshFeed = async (uid, nowMs) => {
  const cached = await listHomeFeedCache(uid);
  if (await isFresh(uid, cached, nowMs)) return cachedFeed(cached);

  // Share the existing Mongo job lock with the periodic refresh path. A
  // different server can finish its batch without a competing cache writer.
  const lockName = `home-feed:refresh:${uid}`;
  const lock = await tryAcquireJobLock(lockName, REFRESH_LOCK_TTL_MS);
  if (!lock.acquired) {
    if (completeCache(cached)) return cachedFeed(cached);
    throw createHttpError(503, 'Recommendations are being refreshed; retry shortly');
  }

  try {
    // The cache may have been refreshed by another server before lock acquisition.
    const latest = await listHomeFeedCache(uid);
    if (await isFresh(uid, latest, nowMs)) return cachedFeed(latest);

    const built = await buildHomeFeed({ userId: uid, nowMs });
    if (!(await renewJobLock(lockName, lock.owner, REFRESH_LOCK_TTL_MS))) {
      throw createHttpError(503, 'Recommendation refresh expired; retry shortly');
    }
    // Stamp the beginning of the computation so preference changes during the
    // computation remain detectable on the next refresh.
    await replaceHomeFeedCache(uid, built.movies, { generatedAt: new Date(nowMs) });
    return { movies: built.movies, source: 'computed' };
  } finally {
    try {
      await releaseJobLock(lockName, lock.owner);
    } catch (error) {
      console.error('[home-feed] release lock failed:', error?.message || error);
    }
  }
};

const getLoginHomeFeed = async (userId, nowMs = Date.now()) => {
  const uid = parseUserId(userId);
  if (!uid) throw createHttpError(401, 'userId majburiy (auth)');
  const key = String(uid);
  if (refreshInFlight.has(key)) return refreshInFlight.get(key);
  const pending = loadOrRefreshFeed(uid, nowMs);
  refreshInFlight.set(key, pending);
  try {
    return await pending;
  } finally {
    refreshInFlight.delete(key);
  }
};

/**
 * Movie detail sahifasi. To'liq lentani javobga solmaydi.
 * Cache eskirgan bo'lsa avval yangilanadi, keyin faqat sahifa o'qiladi.
 *
 * @param {string|import('mongoose').Types.ObjectId} userId
 * @param {{ offset?: number, limit?: number, excludeIds?: string[], genre?: string, nowMs?: number }} [page]
 * @returns {Promise<{ movies: Object[], hasMore: boolean, nextOffset: number, genres: string[], source: 'cache'|'computed' }>}
 */
const getLoginHomeFeedPage = async (
  userId,
  { offset = 0, limit = 10, excludeIds = [], genre = '', version, includeGenres = true, nowMs = Date.now() } = {}
) => {
  const { movies, source } = await getLoginHomeFeed(userId, nowMs);

  const page = await sliceFeedPage(movies, { offset, limit, excludeIds, genre, version, includeGenres });
  return {
    movies: page.movies,
    hasMore: page.hasMore,
    nextOffset: page.nextOffset,
    version: page.version,
    genres: page.genres,
    source,
  };
};

module.exports = {
  getLoginHomeFeed,
  getLoginHomeFeedPage,
};
