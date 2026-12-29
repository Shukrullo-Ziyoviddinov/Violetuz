'use strict';

const config = require('../config');
const { parseShortCatalogId, sharesArtist } = require('../utils/keys');
const { createCatalogRepo } = require('../repositories/catalog.repo');
const { createWatchStateRepo } = require('../repositories/watchState.repo');
const { createProfileRepo } = require('../repositories/profile.repo');
const { createStatsRepo } = require('../repositories/stats.repo');
const { emptyProfile, hydrateProfile } = require('./profile.service');
const { feedScoreOf } = require('./affinity.service');
const { seenStatus } = require('./eligibility.service');

/**
 * Highest interest first. Equal scores stay in shortId order.
 * @param {{ doc: object, score: number }} left
 * @param {{ doc: object, score: number }} right
 */
const byInterest = (left, right) => {
  if (right.score !== left.score) return right.score - left.score;
  return String(left.doc.shortId).localeCompare(String(right.doc.shortId));
};

/**
 * @param {object|undefined} prev
 * @param {object} doc
 */
const sameNeighbor = (prev, doc) => {
  if (!prev || !doc) return false;
  if (sharesArtist(doc.artistId, prev.artistId)) return true;
  if (doc.musicKey && prev.musicKey === doc.musicKey) return true;
  return doc.movieId != null && prev.movieId != null && String(doc.movieId) === String(prev.movieId);
};

/**
 * One ranked list for every row of this type. Neighbors change when another
 * short is still waiting. Each block takes the next slice of that list.
 * @param {object[]} ranked
 * @param {number} block
 * @param {number} limit
 */
const mixNeighbors = (ranked) => {
  const pending = (ranked || []).slice();
  const picked = [];
  while (pending.length) {
    const prev = picked[picked.length - 1];
    let index = pending.findIndex((doc) => !sameNeighbor(prev, doc));
    if (index < 0) index = 0;
    picked.push(pending.splice(index, 1)[0]);
  }
  return picked;
};

const sliceBlock = (ranked, block, limit) => {
  const picked = mixNeighbors(ranked);
  return picked.slice(block * limit, (block + 1) * limit);
};

/**
 * @param {object[]} docs
 * @param {object} profile
 * @param {Map<string, object>} statsByShortId
 * @param {Date} clock
 */
const rankDocs = (docs, profile, statsByShortId, clock) =>
  (docs || [])
    .filter((doc) => doc && doc.shortId)
    .map((doc) => ({
      doc,
      score: feedScoreOf(doc, profile, statsByShortId.get(doc.shortId) || null, clock),
    }))
    .sort(byInterest)
    .map((row) => row.doc);

/**
 * @param {object} doc
 */
const cardOf = (doc) => {
  const parsed = parseShortCatalogId(doc.shortId);
  return {
    shortId: doc.shortId,
    id: parsed ? parsed.numericId : null,
    type: doc.type,
  };
};

/**
 * Same profile and score as the shorts feed. Cards keep one type, skip
 * every watched short, and skip the feed slot order, so a row is the
 * strongest unseen matches, not the next swipe.
 * @param {object} [options]
 */
const PAGE_CACHE_TTL_MS = 60_000;
const PAGE_CACHE_MAX = 100;
const SHELF_CACHE_TTL_MS = 60_000;
const SHELF_CACHE_MAX = 200;

const createShelfService = (options = {}) => {
  const catalog = options.catalogRepo || createCatalogRepo(options.connection);
  const watchesRepo = options.watchRepo || createWatchStateRepo(options.connection);
  const profiles = options.profileRepo || createProfileRepo(options.connection);
  const stats = options.statsRepo || createStatsRepo(options.connection);
  const pageCache = new Map();
  const shelfCache = new Map();
  const shelfInflight = new Map();

  const rememberPage = (key, ordered, nowMs) => {
    if (pageCache.size >= PAGE_CACHE_MAX) {
      const oldest = pageCache.keys().next().value;
      if (oldest !== undefined) pageCache.delete(oldest);
    }
    pageCache.set(key, { ordered, expiresAt: nowMs + PAGE_CACHE_TTL_MS });
  };

  const rememberShelf = (key, picked, nowMs) => {
    if (!shelfCache.has(key) && shelfCache.size >= SHELF_CACHE_MAX) {
      const oldest = shelfCache.keys().next().value;
      if (oldest !== undefined) shelfCache.delete(oldest);
    }
    shelfCache.set(key, { picked, expiresAt: nowMs + SHELF_CACHE_TTL_MS });
  };

  const invalidateUser = (userId) => {
    const prefix = `${userId ? String(userId) : 'guest'}:`;
    pageCache.delete(userId ? String(userId) : 'guest');
    for (const key of shelfCache.keys()) {
      if (key.startsWith(prefix)) shelfCache.delete(key);
    }
  };

  return {
    invalidateUser,

    /**
     * @param {{ userId?: string|null, type: string, block?: number, limit?: number, now?: Date }} input
     */
    async serveShelf(input) {
      const request = input || {};
      const clock = request.now || new Date();
      const nowMs = clock.getTime();
      const userId = request.userId ? String(request.userId) : null;
      const block = request.block || 0;
      const limit = request.limit || config.shelfBlockSize;
      const cacheKey = `${userId || 'guest'}:${request.type}`;
      const hit = shelfCache.get(cacheKey);

      let picked;
      if (hit && nowMs >= hit.expiresAt - SHELF_CACHE_TTL_MS && nowMs < hit.expiresAt) {
        picked = hit.picked;
      } else {
        let pending = shelfInflight.get(cacheKey);
        if (!pending) {
          pending = (async () => {
            const [watchList, storedProfile, docs, statRows] = await Promise.all([
              userId ? watchesRepo.listByUser(userId, config.watchStateReadLimit) : Promise.resolve([]),
              userId ? profiles.findByUserId(userId) : Promise.resolve(null),
              catalog.findMatching(
                { type: request.type },
                config.shelfReadLimit,
                { catalogAddedAt: -1, shortId: 1 }
              ),
              stats.listTop(config.shelfReadLimit),
            ]);
            const warm = Boolean(userId) && watchList.length >= config.coldStartMinViews;
            const stored = warm ? storedProfile : null;
            const profile = warm
              ? hydrateProfile(stored, userId, clock)
              : emptyProfile(userId || 'guest', clock);
            const watchMap = new Map(watchList.map((row) => [row.shortId, row]));
            const statsByShortId = new Map(statRows.map((row) => [row.shortId, row]));
            const ranked = rankDocs(
              (docs || []).filter((doc) => doc && seenStatus(watchMap.get(doc.shortId), clock) === 'unseen'),
              profile,
              statsByShortId,
              clock
            );
            const mixed = mixNeighbors(ranked);
            rememberShelf(cacheKey, mixed, nowMs);
            return mixed;
          })().finally(() => {
            shelfInflight.delete(cacheKey);
          });
          shelfInflight.set(cacheKey, pending);
        }
        picked = await pending;
      }

      return {
        type: request.type,
        block,
        items: picked.slice(block * limit, (block + 1) * limit).map(cardOf),
      };
    },

    /**
     * Shorts page grid. Unseen shorts stay above repeats. Each group is mixed
     * by interest. Shorts inside the repeat window are left out. The swipe
     * feed is a different request and does not use this order.
     * @param {{ userId?: string|null, now?: Date }} input
     */
    async servePage(input) {
      const request = input || {};
      const clock = request.now || new Date();
      const nowMs = clock.getTime();
      const userId = request.userId ? String(request.userId) : null;
      const hasWindow = request.offset != null || request.limit != null;
      const start = hasWindow ? Math.max(0, Math.floor(Number(request.offset) || 0)) : 0;
      const cacheKey = userId || 'guest';
      const cached = hasWindow && start > 0 ? pageCache.get(cacheKey) : null;

      let ordered;
      if (cached && nowMs < cached.expiresAt) {
        ordered = cached.ordered;
      } else {
        const [watchList, storedProfile, docs, statRows] = await Promise.all([
          userId ? watchesRepo.listByUser(userId, config.pageReadLimit) : Promise.resolve([]),
          userId ? profiles.findByUserId(userId) : Promise.resolve(null),
          catalog.findMatching(
            {},
            config.pageReadLimit,
            { catalogAddedAt: -1, shortId: 1 }
          ),
          stats.listTop(config.pageReadLimit),
        ]);
        const warm = Boolean(userId) && watchList.length >= config.coldStartMinViews;
        const stored = warm ? storedProfile : null;
        const profile = warm
          ? hydrateProfile(stored, userId, clock)
          : emptyProfile(userId || 'guest', clock);
        const watchMap = new Map(watchList.map((row) => [row.shortId, row]));
        const statsByShortId = new Map(statRows.map((row) => [row.shortId, row]));
        const unseen = [];
        const repeats = [];
        (docs || []).forEach((doc) => {
          if (!doc || !doc.shortId) return;
          const status = seenStatus(watchMap.get(doc.shortId), clock);
          if (status === 'blocked') return;
          if (status === 'repeat') repeats.push(doc);
          else unseen.push(doc);
        });
        ordered = mixNeighbors(rankDocs(unseen, profile, statsByShortId, clock))
          .concat(mixNeighbors(rankDocs(repeats, profile, statsByShortId, clock)));
        if (hasWindow) {
          rememberPage(cacheKey, ordered, nowMs);
        }
      }

      if (!hasWindow) {
        return { items: ordered.map(cardOf) };
      }
      const take = Math.min(48, Math.max(1, Math.floor(Number(request.limit) || 24)));
      const sliced = ordered.slice(start, start + take).map(cardOf);
      const nextOffset = start + sliced.length;
      return {
        items: sliced,
        nextOffset,
        hasMore: nextOffset < ordered.length,
        total: ordered.length,
      };
    },
  };
};

module.exports = {
  createShelfService,
  sliceBlock,
};
