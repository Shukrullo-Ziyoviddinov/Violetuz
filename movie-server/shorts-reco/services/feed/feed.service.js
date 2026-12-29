'use strict';

const config = require('../../config');
const collections = require('../../config/collections');
const { createCatalogRepo } = require('../../repositories/catalog.repo');
const { createWatchStateRepo } = require('../../repositories/watchState.repo');
const { createProfileRepo } = require('../../repositories/profile.repo');
const { createStatsRepo } = require('../../repositories/stats.repo');
const { createFeedSessionRepo } = require('../../repositories/feedSession.repo');
const { createProfileHeatRepo } = require('../../repositories/profileHeat.repo');
const { createProfileSliceService } = require('../profileHeat/slice');
const { artistIdsOf } = require('../../utils/keys');
const { appendProfileHeat } = require('../profileHeat/attach');
const { topQualifyingMovies, confirmedActors, splitActorSlots } = require('../actors.service');
const { emptyProfile, hydrateProfile } = require('../profile.service');
const { planAnchors } = require('../anchors.service');
const { levelFor, buildSlotPlan } = require('./slotPlan');
const { buildFeed } = require('./feedBuilder');
const { createFeedSessionService, reuseStoredSession, rememberPosition } = require('./feedSession.service');
const { collect: collectProfile } = require('./sources/profile.source');

const movieType = collections.existing.shortsVideos.type;
const musicType = collections.existing.musicShorts.type;

/**
 * @param {Record<string, number>|undefined} map
 * @param {string} prefix
 * @param {number} [limit]
 */
const topValues = (map, prefix, limit = 5) =>
  Object.entries(map || {})
    .filter(([key, value]) => key.startsWith(prefix) && value > 0)
    .sort((left, right) => right[1] - left[1])
    .slice(0, limit)
    .map(([key]) => key.slice(prefix.length));

/**
 * @param {object|null} row
 * @param {object|null} sample
 */
const describeAnchor = (row, sample) => {
  if (!row) return null;
  const doc = sample || {};
  return {
    key: row.key,
    kind: row.kind,
    type: doc.type || (row.kind === 'movie' ? movieType : musicType),
    movieId: row.movieId != null ? row.movieId : (doc.movieId == null ? null : doc.movieId),
    musicKey: row.musicKey || doc.musicKey || null,
    artistId: row.artistId || doc.artistId || null,
    songGroupId: doc.songGroupId || null,
    contentType: doc.contentType || null,
    movieGenres: doc.movieGenres || [],
    movieCountries: doc.movieCountries || [],
    musicGenres: doc.musicGenres || [],
    musicCountries: doc.musicCountries || [],
    franchiseMovieIds: doc.franchiseMovieIds || [],
  };
};

/**
 * @param {object} anchor
 * @param {Function} query
 */
const loadAnchorSample = async (anchor, query) => {
  if (!anchor) return null;
  if (anchor.kind === 'movie' && anchor.movieId != null) {
    return (await query({ type: movieType, movieId: anchor.movieId }, 1))[0] || null;
  }
  if (anchor.kind === 'music' && anchor.musicKey) {
    return (await query({ musicKey: anchor.musicKey }, 1))[0] || null;
  }
  const artistIds = artistIdsOf(anchor.artistId);
  if (anchor.kind === 'artist' && artistIds.length) {
    const artistId = artistIds.length === 1 ? artistIds[0] : { $in: artistIds };
    return (await query({ artistId }, 1))[0] || null;
  }
  return null;
};

/**
 * @param {object} profile
 * @param {{ findActorsForMovies: Function }} catalog
 * @param {number} slotCount
 */
const actorQueueFor = async (profile, catalog, slotCount) => {
  if (!slotCount) return [];
  const qualifying = topQualifyingMovies(profile.longTerm.movieEngagementRaw);
  const movieIds = qualifying.map((row) => Number(row.movieId)).filter((id) => Number.isFinite(id));
  const found = movieIds.length ? await catalog.findActorsForMovies(movieIds) : new Map();
  const movies = qualifying.map((row) => ({
    ...row,
    actors: found.get(Number(row.movieId)) || [],
  }));
  const assignment = splitActorSlots(confirmedActors(movies, profile.longTerm.actorPenalty).scores, slotCount);
  const queue = [];
  Object.keys(assignment).forEach((id) => {
    for (let i = 0; i < assignment[id]; i += 1) queue.push(id);
  });
  return queue;
};

/**
 * Last served feed rows that already have a watch. Order stays oldest to newest.
 * @param {object[]|undefined} sessionItems
 * @param {Map<string, object>} watches
 */
const fatigueRows = (sessionItems, watches) => {
  const rows = [];
  const items = sessionItems || [];
  for (let i = items.length - 1; i >= 0 && rows.length < config.fatigueServedCount; i -= 1) {
    const watch = watches.get(items[i].shortId);
    if (!watch || watch.isProvisional === true) continue;
    rows.push({ anchorKey: items[i].anchorKey, bestPassRatio: watch.bestPassRatio });
  }
  return rows.reverse();
};

/**
 * @param {object} profile
 */
const userTopsOf = (profile) => {
  const countries = topValues(profile.longTerm.countries, 'c:');
  return {
    genres: topValues(profile.longTerm.genres, 'g:'),
    countries,
    musicGenres: topValues(profile.longTerm.musicGenres, 'mg:'),
    musicCountries: countries,
  };
};

/**
 * @param {object} options
 */
/**
 * @param {object} profile
 * @returns {Record<string, number>}
 */
const genreScoresOf = (profile) => {
  const longTerm = profile && profile.longTerm ? profile.longTerm : {};
  return {
    ...(longTerm.genres || {}),
    ...(longTerm.musicGenres || {}),
  };
};

const createFeedService = (options = {}) => {
  const catalog = options.catalogRepo || createCatalogRepo(options.connection);
  const watchesRepo = options.watchRepo || createWatchStateRepo(options.connection);
  const profiles = options.profileRepo || createProfileRepo(options.connection);
  const stats = options.statsRepo || createStatsRepo(options.connection);
  const sessionRepo = options.sessionRepo || createFeedSessionRepo(options.connection);
  const sessions = createFeedSessionService(sessionRepo, { now: options.now });
  const query = (filter, limit, sort) => catalog.findMatching(filter, limit, sort);
  const heatRepo = options.profileHeatRepo
    || (options.connection ? createProfileHeatRepo(options.connection) : null);
  const profileSlice = options.profileSlice
    || (heatRepo
      ? createProfileSliceService({ heatRepo, catalogRepo: catalog, now: options.now })
      : null);

  return {
    /**
     * @param {{ userId?: string|null, sessionId?: string, position?: number, limit?: number, now?: Date }} input
     */
    async serveFeed(input) {
      const request = input || {};
      const at = request.now || new Date();
      const userId = request.userId ? String(request.userId) : null;
      const limit = request.limit || config.feedBatchSize;
      let [storedSession, storedProfile] = await Promise.all([
        request.sessionId ? sessionRepo.findById(request.sessionId) : Promise.resolve(null),
        userId ? profiles.findByUserId(userId) : Promise.resolve(null),
      ]);
      if (storedSession && userId && storedSession.userId && storedSession.userId !== userId) {
        storedSession = null;
      }
      const profileVersion = storedProfile && Number.isInteger(storedProfile.version)
        ? storedProfile.version
        : 0;
      const raised = rememberPosition(storedSession, request.position);
      const reused = reuseStoredSession(
        storedSession,
        request.position,
        limit,
        profileVersion,
        at
      );
      if (reused) {
        if (raised) await sessionRepo.save(storedSession);
        return reused;
      }

      const [focusDoc, watchList, popular] = await Promise.all([
        request.focus && !storedSession
          ? catalog.findByClientShortId(request.focus)
          : Promise.resolve(null),
        userId ? watchesRepo.listByUser(userId, config.watchStateReadLimit) : Promise.resolve([]),
        stats.listTop(config.candidateFetchLimit),
      ]);

      let focusItem = null;
      if (focusDoc && focusDoc.shortId) {
        focusItem = {
          shortId: focusDoc.shortId,
          slot: 'explore',
          anchorKey: null,
          type: focusDoc.type,
          contentType: focusDoc.contentType == null ? null : focusDoc.contentType,
          movieId: focusDoc.movieId == null ? null : focusDoc.movieId,
          artistId: focusDoc.artistId || null,
          musicKey: focusDoc.musicKey || null,
          repeat: false,
        };
      }

      const watchMap = new Map(watchList.map((row) => [row.shortId, row]));
      const profile = userId
        ? hydrateProfile(storedProfile, userId, at)
        : emptyProfile('guest', at);
      const viewCount = watchList.length;
      const cold = !userId || viewCount < config.coldStartMinViews;
      const planned = planAnchors({
        items: profile.session.items || [],
        multipliers: profile.anchorMultipliers,
        locks: profile.anchorLocks,
        fatigue: profile.anchorFatigue,
        pinned: profile.anchorPinned,
        served: fatigueRows(storedSession && storedSession.items, watchMap),
        now: at,
      });
      let saveProfilePromise = Promise.resolve();
      if (userId) {
        profile.anchorMultipliers = planned.multipliers;
        profile.anchorLocks = planned.locks;
        profile.anchorFatigue = planned.fatigue;
        profile.anchorPinned = planned.pinned;
        profile.updatedAt = at;
        saveProfilePromise = profiles.save(profile);
      }

      // Per-request query memoization: identical catalog queries across the 20 slots
      // hit MongoDB once instead of 15-40 times, preserving 100% identical results.
      const queryCache = new Map();
      const memoQuery = async (filter, fetchLimit, sort) => {
        const key = JSON.stringify([filter || {}, fetchLimit ?? null, sort || null]);
        let pending = queryCache.get(key);
        if (!pending) {
          pending = Promise.resolve(query(filter, fetchLimit, sort));
          queryCache.set(key, pending);
        }
        const rows = await pending;
        return Array.isArray(rows) ? rows.slice() : rows;
      };

      const popularIds = popular.map((row) => row.shortId).filter(Boolean);
      const statsByShortId = new Map(popular.map((row) => [row.shortId, row]));
      const finish = (built, page) => appendProfileHeat(built, {
        select: profileSlice
          ? (share) => profileSlice.selectForUser({ ...share, now: at })
          : null,
        userId,
        genreScores: genreScoresOf(profile),
        watches: watchMap,
        exclude: page && page.exclude,
        logger: options.logger || null,
      });
      const [, served] = await Promise.all([
        saveProfilePromise,
        sessions.serve({
          sessionId: request.sessionId,
          userId,
          position: request.position,
          limit,
          profileVersion,
          focusItem,
          build: async (page) => {
            if (cold) {
              const coldPool = await memoQuery({}, config.similarFetchLimit, { catalogAddedAt: -1 });
              const profileDocs = userId && viewCount > 0
                ? await collectProfile({
                  query: memoQuery,
                  fetchLimit: config.candidateFetchLimit,
                  similarLimit: config.similarFetchLimit,
                  userTops: userTopsOf(profile),
                  profile,
                  statsByShortId,
                  now: at,
                })
                : [];
              return finish(await buildFeed({
                ...page,
                cold: true,
                coldPool,
                popularIds,
                profileDocs,
                viewCount,
                limit,
                now: at,
              }), page);
            }

            const levelName = levelFor(planned.levelStrength).name;
            const plan = buildSlotPlan({
              strength: planned.levelStrength,
              dominant: planned.dominant,
              actorSlots: config.actorSlotsByLevel[levelName] || 0,
            });
            const primary = planned.active[0] || null;
            const actorSlotCount = plan.slots.filter((slot) => slot.source === 'actor').length;
            const [anchorSample, actorQueue] = await Promise.all([
              loadAnchorSample(primary, memoQuery),
              actorQueueFor(profile, catalog, actorSlotCount),
            ]);
            const anchor = describeAnchor(primary, anchorSample);
            return finish(await buildFeed({
              ...page,
              slots: plan.slots,
              anchor,
              topAnchorKeys: planned.active.slice(0, 2).map((row) => row.key),
              actorQueue,
              engagedMovieIds: watchList.map((row) => row.movieId).filter((id) => id != null),
              watches: watchMap,
              profile,
              userTops: userTopsOf(profile),
              popularIds,
              statsByShortId,
              query: memoQuery,
              fetchLimit: config.candidateFetchLimit,
              similarLimit: config.similarFetchLimit,
              limit,
              now: at,
              logger: options.logger || null,
            }), page);
          },
        }),
      ]);
      return served;
    },
  };
};

module.exports = {
  createFeedService,
  describeAnchor,
  fatigueRows,
  topValues,
};
