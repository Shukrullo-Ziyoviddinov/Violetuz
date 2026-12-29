/**
 * HTTP handlers for recommended-artists routes.
 *
 * @module recommendation-artists/controllers
 */

'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const {
  readPaginationParams,
  paginateArray,
} = require('../../utils/paginateFeed');
const { hydrateArtistWindowRows } = require('../../utils/hydrateMusicWindow');
const {
  getRecommendedArtists,
  getTrendingArtists,
} = require('../services/artistWatchCount.service');
const { getTopArtists, getWeeklyTopArtists } = require('../services/topArtists.service');
const { getPopularArtists } = require('../services/popularArtistsRead.service');
const {
  getGuestRecommendedArtists,
} = require('../services/guestRecommendedArtists.service');
const { scoringWeights } = require('../config/scoringWeights');

const artistKey = (item) => String(item?.artistId ?? item?.id ?? '');

const mergePersonalAndTrendingArtists = (personalList = [], trendingList = []) => {
  const seen = new Set();
  const merged = [];
  for (const row of personalList || []) {
    const key = artistKey(row);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(row);
  }
  for (const row of trendingList || []) {
    const key = artistKey(row);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(row);
  }
  return merged;
};

/**
 * GET /api/recommended-artists
 */
const listRecommendedArtists = asyncHandler(async (req, res) => {
  const hasOffset = req.query?.offset !== undefined;
  const includeTrending =
    req.query?.includeTrending === '1' || req.query?.includeTrending === 'true';
  const poolLimit = hasOffset ? req.query?.totalLimit : req.query?.limit;

  const [result, trendingResult] = await Promise.all([
    getRecommendedArtists(req.authUser._id, {
      limit: poolLimit,
      minScore: req.query?.minScore,
    }),
    hasOffset && includeTrending
      ? getTrendingArtists({ limit: poolLimit })
      : Promise.resolve(null),
  ]);

  if (hasOffset) {
    const list = includeTrending
      ? mergePersonalAndTrendingArtists(result.artists, trendingResult?.artists)
      : (result.artists || []);
    const { offset, limit, version } = readPaginationParams(req.query);
    const page = paginateArray(list, {
      offset,
      limit,
      version,
      getKey: artistKey,
    });
    const items = await hydrateArtistWindowRows(page.items);
    return sendSuccess(res, { data: { ...result, ...page, items } });
  }

  return sendSuccess(res, { data: result });
});

/**
 * POST /api/recommended-artists/guest
 * Body: { localHistory: [{ m, ct, r, t }, ...], limit?, minScore? }
 * Auth YO‘Q. DB’ga yozilmaydi — localHistory → distinct artist scores.
 */
const postGuestRecommendedArtists = asyncHandler(async (req, res) => {
  const hasOffset = req.query?.offset !== undefined || req.body?.offset !== undefined;
  const includeTrending =
    req.body?.includeTrending === true ||
    req.query?.includeTrending === '1' ||
    req.query?.includeTrending === 'true';
  const poolLimit = hasOffset
    ? (req.body?.totalLimit ?? req.query?.totalLimit)
    : (req.body?.limit ?? req.query?.limit);

  const [result, trendingResult] = await Promise.all([
    getGuestRecommendedArtists({
      localHistory: req.body?.localHistory,
      limit: poolLimit,
      minScore: req.body?.minScore ?? req.query?.minScore,
    }),
    hasOffset && includeTrending
      ? getTrendingArtists({ limit: poolLimit })
      : Promise.resolve(null),
  ]);

  if (hasOffset) {
    const list = includeTrending
      ? mergePersonalAndTrendingArtists(result.artists, trendingResult?.artists)
      : (result.artists || []);
    const { offset, limit, version } = readPaginationParams(req.query, req.body);
    const page = paginateArray(list, {
      offset,
      limit,
      version,
      getKey: artistKey,
    });
    const items = await hydrateArtistWindowRows(page.items);
    return sendSuccess(res, { data: { ...result, ...page, items } });
  }

  return sendSuccess(res, { data: result });
});

/**
 * GET /api/recommended-artists/trending
 * Public global trending artists.
 */
const listTrendingArtists = asyncHandler(async (req, res) => {
  const hasOffset = req.query?.offset !== undefined;
  const result = await getTrendingArtists({
    limit: hasOffset ? req.query?.totalLimit : req.query?.limit,
    windowDays: req.query?.windowDays,
  });
  if (hasOffset) {
    const { offset, limit, version } = readPaginationParams(req.query);
    const page = paginateArray(result.artists || [], {
      offset,
      limit,
      version,
      getKey: artistKey,
    });
    const items = await hydrateArtistWindowRows(page.items);
    return sendSuccess(res, { data: { ...result, ...page, items } });
  }
  return sendSuccess(res, { data: result });
});

/**
 * GET /api/recommended-artists/top
 * Public Top-N artists leaderboard (default 10).
 */
const listTopArtists = asyncHandler(async (req, res) => {
  const hasOffset = req.query?.offset !== undefined;
  const result = await getTopArtists({
    limit: hasOffset ? req.query?.totalLimit : req.query?.limit,
    windowDays: req.query?.windowDays,
  });
  if (hasOffset) {
    const { offset, limit, version } = readPaginationParams(req.query);
    const page = paginateArray(result.artists || [], {
      offset,
      limit,
      version,
      getKey: artistKey,
    });
    const items = await hydrateArtistWindowRows(page.items);
    return sendSuccess(res, { data: { ...result, ...page, items } });
  }
  return sendSuccess(res, { data: result });
});

/**
 * GET /api/recommended-artists/weekly-top
 * Public weekly Top-N (rolling 7 days).
 */
const listWeeklyTopArtists = asyncHandler(async (req, res) => {
  const hasOffset = req.query?.offset !== undefined;
  const result = await getWeeklyTopArtists({
    limit: hasOffset ? req.query?.totalLimit : req.query?.limit,
    windowDays: req.query?.windowDays,
  });
  if (hasOffset) {
    const { offset, limit, version } = readPaginationParams(req.query);
    const page = paginateArray(result.artists || [], {
      offset,
      limit,
      version,
      getKey: artistKey,
    });
    const items = await hydrateArtistWindowRows(page.items);
    return sendSuccess(res, { data: { ...result, ...page, items } });
  }
  return sendSuccess(res, { data: result });
});

/**
 * GET /api/recommended-artists/popular
 * Public Mashhur artistlar (rolling 30 days, limit 20). Oyna configdan.
 */
const listPopularArtists = asyncHandler(async (req, res) => {
  const hasOffset = req.query?.offset !== undefined;
  const result = await getPopularArtists({
    limit: hasOffset ? req.query?.totalLimit : req.query?.limit,
  });
  if (hasOffset) {
    const { offset, limit, version } = readPaginationParams(req.query);
    const page = paginateArray(result.artists || [], {
      offset,
      limit,
      version,
      getKey: artistKey,
    });
    const items = await hydrateArtistWindowRows(page.items);
    return sendSuccess(res, { data: { ...result, ...page, items } });
  }
  return sendSuccess(res, { data: result });
});

/**
 * GET /api/recommended-artists/config
 */
const getConfig = asyncHandler(async (_req, res) => {
  return sendSuccess(res, {
    data: {
      minContentCount: scoringWeights.minContentCount ?? 2,
      defaultLimit: scoringWeights.defaultLimit ?? 40,
      topLimit: scoringWeights.topLimit ?? 10,
      weeklyWindowDays: scoringWeights.weeklyWindowDays ?? 7,
    },
  });
});

module.exports = {
  listRecommendedArtists,
  postGuestRecommendedArtists,
  listTrendingArtists,
  listTopArtists,
  listWeeklyTopArtists,
  listPopularArtists,
  getConfig,
};
