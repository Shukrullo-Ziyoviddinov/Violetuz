/**
 * Mehmon "Siz uchun".
 * POST localHistory. Hisob xotirada. home_feed_cache va bo'lim jadvallariga yozilmaydi.
 * Shaxsiy cache yo'q — bo'sh tarixda trend, yangi kino va exploration qoladi.
 *
 * @module home-feed/services/guestFeed.service
 */

'use strict';

const { sanitizeLocalHistory } = require('../../recommendation/services/guestAffinityBuilder.service');
const { badRequest } = require('../../utils/errors');
const { isWatchedProgress } = require('../repositories/watchProgress.read');
const { listTrendingSource } = require('../sources/trending.source');
const { listFreshSource } = require('../sources/fresh.source');
const { listExplorationSource } = require('../sources/exploration.source');
const { listCollaborativeFromSeeds } = require('../sources/collaborative.source');
const { assembleHomeFeed } = require('../rank/buildFeed');
const { homeFeedWeights } = require('../config/homeFeedWeights');
const { sliceFeedPage } = require('./feedPage');
const { fingerprint, encodeGuestContinuation, decodeGuestContinuation } = require('./guestContinuation');

const COLD_GUEST_TTL_MS = 3 * 60 * 1000;
const COLD_GUEST_STALE_MS = 15 * 60 * 1000;
let coldGuestCache = null;
let coldGuestInflight = null;

/**
 * @param {{ localHistory?: unknown, nowMs?: number }} [opts]
 * @returns {Promise<{ movies: Object[], source: 'guest' }>}
 */
const buildGuestHomeFeed = async ({ localHistory = null, nowMs = Date.now(), parsedHistory } = {}) => {
  const parsed = parsedHistory || sanitizeLocalHistory(localHistory, { nowMs });
  if (!parsed.ok) {
    throw badRequest(parsed.error);
  }

  const compute = async () => {
    const watchedIds = new Set();
    const watchedOrder = [];
    for (const event of parsed.events) {
      if (!isWatchedProgress(0, event.r)) continue;
      const movieId = String(event.m);
      watchedIds.add(movieId);
      watchedOrder.push(movieId);
    }
    const seedTake = homeFeedWeights.coOccurrence.recentSeedMovies;
    const seeds = watchedOrder.slice(-Math.max(1, seedTake));

    const [collaborative, trending, fresh, exploration] = await Promise.all([
      listCollaborativeFromSeeds(seeds),
      listTrendingSource(),
      listFreshSource(nowMs),
      listExplorationSource(null, { watchedIds }),
    ]);

    const feed = await assembleHomeFeed({
      personal: [],
      collaborative,
      trending,
      fresh,
      exploration,
      watchedIds,
    });

    const result = {
      movies: feed.movies,
      source: 'guest',
    };

    if (parsed.events.length === 0) {
      coldGuestCache = {
        value: result,
        createdAt: nowMs,
        expiresAt: nowMs + COLD_GUEST_TTL_MS,
        staleUntil: nowMs + COLD_GUEST_STALE_MS,
      };
    }

    return result;
  };

  if (parsed.events.length === 0) {
    const refresh = () => {
      if (coldGuestInflight) return coldGuestInflight;
      coldGuestInflight = compute().finally(() => {
        coldGuestInflight = null;
      });
      return coldGuestInflight;
    };

    if (coldGuestCache && nowMs >= coldGuestCache.createdAt && nowMs < coldGuestCache.staleUntil) {
      if (nowMs >= coldGuestCache.expiresAt) {
        refresh().catch(() => {});
      }
      return coldGuestCache.value;
    }
    return refresh();
  }

  return compute();
};

/**
 * Mehmon lentasidan sahifa. Javobda faqat so'ralgan bo'lak.
 *
 * @param {{ localHistory?: unknown, offset?: number, limit?: number, excludeIds?: string[], genre?: string, nowMs?: number }} [opts]
 * @returns {Promise<{ movies: Object[], hasMore: boolean, nextOffset: number, genres: string[], source: 'guest' }>}
 */
const buildGuestHomeFeedPage = async ({
  localHistory = null,
  offset = 0,
  limit = 10,
  excludeIds = [],
  genre = '',
  version,
  includeGenres = true,
  nowMs = Date.now(),
} = {}, dependencies = {}) => {
  const parsed = sanitizeLocalHistory(localHistory, { nowMs });
  if (!parsed.ok) throw badRequest(parsed.error);
  const input = fingerprint(parsed.events, genre, excludeIds);
  const continuation = offset > 0 && typeof version === 'string' && version.startsWith('g1.')
    ? decodeGuestContinuation(version, input, nowMs) : null;
  const feed = continuation || await (dependencies.buildFeed || buildGuestHomeFeed)({ localHistory, nowMs, parsedHistory: parsed });
  const page = await (dependencies.slicePage || sliceFeedPage)(feed.movies, {
    offset, limit, excludeIds, genre, version: continuation?.version || version, includeGenres,
  });
  const pageVersion = continuation
    ? version
    : encodeGuestContinuation({ movies: feed.movies, version: page.version, fingerprint: input, nowMs });
  return {
    movies: page.movies,
    hasMore: page.hasMore,
    nextOffset: page.nextOffset,
    version: pageVersion,
    genres: page.genres,
    source: 'guest',
  };
};

module.exports = {
  buildGuestHomeFeed,
  buildGuestHomeFeedPage,
};
