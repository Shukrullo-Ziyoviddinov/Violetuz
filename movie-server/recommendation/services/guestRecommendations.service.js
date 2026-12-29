/**
 * Guest recommendations — same scoring/trending/blend as login precompute,
 * but affinity from localHistory (stateless). NEVER writes user_* collections.
 *
 * @module recommendation/services/guestRecommendations.service
 */

'use strict';

const { createHash } = require('node:crypto');
const { scoringWeights } = require('../config/scoringWeights');
const { hasPersonalizationSignal } = require('./scoring.service');
const { scoreMoviesBlended } = require('./blending.service');
const { diversifyRecommendations } = require('./diversity.service');
const { buildCategoryCandidatePool, findMoviesByIdsPreserveOrder } = require('../repositories/movieProjection.repository');
const {
  sanitizeLocalHistory,
  buildAffinityMapFromEvents,
  guestHistoryConfig,
} = require('./guestAffinityBuilder.service');
const { badRequest } = require('../../utils/errors');

const COLD_GUEST_CATEGORY_TTL_MS = 3 * 60 * 1000;
const COLD_GUEST_CATEGORY_STALE_MS = 15 * 60 * 1000;
const WARM_GUEST_CATEGORY_TTL_MS = 60 * 1000;
const WARM_GUEST_CATEGORY_STALE_MS = 5 * 60 * 1000;
const MAX_GUEST_CATEGORY_CACHE = 250;
const GUEST_STALE_WINDOW_TTL_MS = 10 * 60 * 1000;
const coldCategoryCache = new Map();
const coldCategoryInflight = new Map();
const previousGuestSnapshots = new Map();

const buildGuestCategoryCacheKey = (category, limit, hydrate, events) => {
  const base = `${category}:${limit}:${hydrate ? 1 : 0}`;
  if (!events.length) return `cold:${base}`;
  const sig = createHash('sha1').update(JSON.stringify(events)).digest('hex');
  return `warm:${base}:${sig}`;
};

/**
 * POST /api/recommendations/:category/guest
 *
 * @param {Object} params
 * @param {string} params.category
 * @param {unknown} params.localHistory
 * @param {number} [params.limit]
 * @param {boolean} [params.hydrate]
 */
const getGuestRecommendationsByCategory = async (params = {}) => {
  const category = String(params.category || '').trim();
  const limit = Math.max(
    1,
    Math.min(Number(params.limit) || scoringWeights.topN, scoringWeights.topN)
  );
  const hydrate = params.hydrate !== false;
  const nowMs = Date.now();

  if (!category) {
    throw badRequest('category majburiy');
  }

  // Pre-validate length / ids before any heavy work
  const preview = sanitizeLocalHistory(params.localHistory, { nowMs });
  if (!preview.ok) {
    throw badRequest(preview.error);
  }

  const isColdGuest = preview.events.length === 0;
  const cacheKey = buildGuestCategoryCacheKey(category, limit, hydrate, preview.events);

  const compute = async () => {

  const historyIds = [...new Set(preview.events.map((e) => e.m))];
  const historyMovies = historyIds.length
    ? await findMoviesByIdsPreserveOrder(historyIds)
    : [];
  const moviesById = new Map(historyMovies.map((m) => [m.id, m]));

  const built = buildAffinityMapFromEvents(preview.events, {
    category,
    moviesById,
    nowMs,
  });

  const { affinityMap, experienceCount, watchedIds } = built;
  const personalized = hasPersonalizationSignal(affinityMap);

  const popularLimit =
    scoringWeights.candidatePoolPopular ?? scoringWeights.candidatePoolSize ?? 300;
  const affinityLimit = scoringWeights.candidatePoolAffinity ?? 150;

  const movies = await buildCategoryCandidatePool(category, {
    affinityMap: personalized ? affinityMap : null,
    popularLimit,
    affinityLimit: personalized ? affinityLimit : 0,
    seedGenres: scoringWeights.affinitySeedGenres,
    seedCountries: scoringWeights.affinitySeedCountries,
    seedActors: scoringWeights.affinitySeedActors,
  });

  // Pass experienceCount explicitly — no userId → no DB experience lookup
  const scored = await scoreMoviesBlended(movies, {
    category,
    experienceCount,
    scoreOptions: {
      affinityMap,
      watchedIds,
      now: nowMs,
    },
  });

  const diversified = diversifyRecommendations(scored, { limit });
  const generatedAt = new Date(nowMs);
  const alpha = diversified[0]?.alpha ?? scored[0]?.alpha ?? 0;

  const items = diversified.map((item, index) => ({
    movieId: String(item.movie.id),
    score: item.score,
    rank: index + 1,
  }));

  /** @type {Object} */
  const result = {
    userId: null,
    category,
    source: personalized ? 'guest_blended' : 'guest_trending',
    generatedAt,
    queuedRefresh: false,
    alpha,
    experienceCount,
    historySize: preview.events.length,
    maxEntries: guestHistoryConfig.MAX_ENTRIES,
    items,
  };

  if (hydrate && items.length) {
    const docs = await findMoviesByIdsPreserveOrder(items.map((i) => i.movieId));
    const scoreById = new Map(items.map((i) => [String(i.movieId), i]));
    result.movies = docs.map((movie) => ({
      ...movie,
      recommendationScore: scoreById.get(String(movie.id))?.score ?? null,
      recommendationRank: scoreById.get(String(movie.id))?.rank ?? null,
    }));
  } else {
    result.movies = [];
  }

  if (cacheKey) {
    const now = Date.now();
    const existing = coldCategoryCache.get(cacheKey);
    if (existing?.value?.items?.length) {
      if (!previousGuestSnapshots.has(cacheKey) && previousGuestSnapshots.size >= MAX_GUEST_CATEGORY_CACHE) {
        const oldestSnap = previousGuestSnapshots.keys().next().value;
        if (oldestSnap !== undefined) previousGuestSnapshots.delete(oldestSnap);
      }
      previousGuestSnapshots.set(cacheKey, {
        items: existing.value.items,
        expiresAt: now + GUEST_STALE_WINDOW_TTL_MS,
      });
    }
    if (!coldCategoryCache.has(cacheKey) && coldCategoryCache.size >= MAX_GUEST_CATEGORY_CACHE) {
      const oldest = coldCategoryCache.keys().next().value;
      if (oldest !== undefined) coldCategoryCache.delete(oldest);
    }
    coldCategoryCache.set(cacheKey, {
      value: result,
      expiresAt: now + (isColdGuest ? COLD_GUEST_CATEGORY_TTL_MS : WARM_GUEST_CATEGORY_TTL_MS),
      staleUntil: now + (isColdGuest ? COLD_GUEST_CATEGORY_STALE_MS : WARM_GUEST_CATEGORY_STALE_MS),
    });
  }

  return result;
  };

  if (cacheKey) {
    const refresh = () => {
      if (coldCategoryInflight.has(cacheKey)) return coldCategoryInflight.get(cacheKey);
      const pending = compute().finally(() => {
        coldCategoryInflight.delete(cacheKey);
      });
      coldCategoryInflight.set(cacheKey, pending);
      return pending;
    };

    const hit = coldCategoryCache.get(cacheKey);
    if (hit && nowMs < hit.staleUntil) {
      if (nowMs >= hit.expiresAt) {
        refresh().catch(() => {});
      }
      const prevSnap = previousGuestSnapshots.get(cacheKey);
      const previousStaleItems = prevSnap && nowMs < prevSnap.expiresAt ? prevSnap.items : undefined;
      return previousStaleItems ? { ...hit.value, previousStaleItems } : hit.value;
    }
    const fresh = await refresh();
    const prevSnap = previousGuestSnapshots.get(cacheKey);
    const previousStaleItems = prevSnap && Date.now() < prevSnap.expiresAt ? prevSnap.items : undefined;
    return previousStaleItems ? { ...fresh, previousStaleItems } : fresh;
  }

  return compute();
};

module.exports = {
  getGuestRecommendationsByCategory,
};
