/**
 * HTTP handlers for recommendation routes.
 * @module recommendation/controllers
 */

'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const { badRequest } = require('../../utils/errors');
const { scoringWeights } = require('../config/scoringWeights');
const { getRecommendationsByCategory } = require('../services/serve.service');
const { readCategoryWindow } = require('../services/categoryWindow.service');
const { reportMovieProgress } = require('../services/progress.service');
const {
  getGuestRecommendationsByCategory,
} = require('../services/guestRecommendations.service');
const {
  getWeeklyTopMoviesFromWatchEvents,
} = require('../services/weeklyTopMoviesRead.service');
const {
  getChannelWeeklyTopMovies,
} = require('../services/channelWeeklyTopMovies.service');
const {
  getMonthlyTopMoviesFromWatchEvents,
} = require('../services/monthlyTopMoviesRead.service');
const {
  getMostWatchedMoviesFromWatchEvents,
  hydrateMostWatchedMovies,
} = require('../services/mostWatchedMoviesRead.service');
const {
  readPaginationParams,
  paginateArray,
} = require('../../utils/paginateFeed');

/**
 * GET /api/recommendations/config/progress
 * FE threshold sync (no auth — public knobs only).
 */
const getProgressConfig = asyncHandler(async (_req, res) => {
  const progress = scoringWeights.progress || {};
  return sendSuccess(res, {
    data: {
      minWatchedSeconds: progress.minWatchedSeconds ?? 300,
      shortFilmCompleteRatio: progress.shortFilmCompleteRatio ?? 0.8,
      affinityMinDelta: progress.affinityMinDelta ?? 0.1,
    },
  });
});

/**
 * GET /api/recommendations/weekly-top
 * Public. Faqat WatchEvent o‘qiydi — progress/affinity yozilmaydi.
 */
const getWeeklyTopMovies = asyncHandler(async (req, res) => {
  const result = await getWeeklyTopMoviesFromWatchEvents({
    limit: req.query?.limit,
  });

  return sendSuccess(res, { data: result });
});

/**
 * GET /api/recommendations/weekly-top/channel/:channelId
 * Umumiy haftalik tartib. Ro‘yxatdan oldin faqat shu kanal kinolari qoladi.
 */
const getChannelWeeklyTopMoviesHandler = asyncHandler(async (req, res) => {
  const hasOffset = req.query?.offset !== undefined;
  const result = await getChannelWeeklyTopMovies({
    channelId: req.params.channelId,
  });

  if (hasOffset) {
    const { offset, limit, version } = readPaginationParams(req.query, {}, 6);
    const page = paginateArray(result.movies, {
      offset,
      limit,
      version,
      getKey: (row) => row?.movieId ?? row?.id,
    });
    const hydrated = await hydrateMostWatchedMovies(page.items);
    return sendSuccess(res, {
      data: {
        ...result,
        movies: hydrated,
        hasMore: page.hasMore,
        nextOffset: page.nextOffset,
        total: page.total,
        version: page.version,
      },
    });
  }

  return sendSuccess(res, { data: result });
});

/**
 * GET /api/recommendations/monthly-top
 * Public. Hafta bilan bir xil ranker, oyna 30 kun. Yozuv yo‘q.
 */
const getMonthlyTopMovies = asyncHandler(async (req, res) => {
  const result = await getMonthlyTopMoviesFromWatchEvents({
    limit: req.query?.limit,
  });

  return sendSuccess(res, { data: result });
});

/**
 * GET /api/recommendations/most-watched
 * Public. Oxirgi 7 kun, limit 20. Hafta/oy top 10 ga yozilmaydi.
 */
const getMostWatchedMovies = asyncHandler(async (req, res) => {
  const channelId = String(req.query?.channelId || '').trim();
  const hasOffset = req.query?.offset !== undefined;
  if (hasOffset) {
    const result = await getMostWatchedMoviesFromWatchEvents({
      limit: req.query?.totalLimit,
      ...(channelId ? { channelId } : {}),
      hydrate: false,
    });
    const { offset, limit, version } = readPaginationParams(req.query, {}, 10);
    const page = paginateArray(result.movies, {
      offset,
      limit,
      version,
      getKey: (row) => row?.movieId ?? row?.id,
    });
    const hydrated = await hydrateMostWatchedMovies(page.items);
    return sendSuccess(res, {
      data: {
        ...result,
        movies: hydrated,
        hasMore: page.hasMore,
        nextOffset: page.nextOffset,
        total: page.total,
        version: page.version,
      },
    });
  }

  const hydrate = req.query?.hydrate === '1' || req.query?.hydrate === 'true';
  const result = await getMostWatchedMoviesFromWatchEvents({
    limit: req.query?.limit,
    ...(channelId ? { channelId } : {}),
    ...(hydrate ? { hydrate: true } : {}),
  });

  return sendSuccess(res, { data: result });
});

const readWindowWithSwrFallback = async (result, request) => {
  try {
    return await readCategoryWindow(result, request);
  } catch (err) {
    if (err?.status === 409 && request?.version && Array.isArray(result?.previousStaleItems)) {
      return readCategoryWindow({ ...result, items: result.previousStaleItems }, request);
    }
    throw err;
  }
};

/**
 * GET /api/recommendations/:category?limit=
 * userId faqat auth session dan — query orqali boshqa user o‘qib bo‘lmaydi.
 */
const getByCategory = asyncHandler(async (req, res) => {
  const paged = req.query?.offset != null;
  let filters;
  if (paged && req.query.filters != null) {
    try {
      filters = JSON.parse(req.query.filters);
    } catch {
      throw badRequest('Invalid recommendation filters');
    }
  }
  const result = await getRecommendationsByCategory({
    userId: req.authUser._id,
    category: req.params.category,
    limit: paged ? undefined : req.query?.limit,
    hydrate: !paged && req.query?.hydrate !== 'false',
    lazy: paged ? false : req.query?.lazy,
    staleWhileRevalidate: paged,
  });

  return sendSuccess(res, {
    data: paged ? await readWindowWithSwrFallback(result, { ...req.query, filters }) : result,
  });
});

/**
 * POST /api/recommendations/:category/guest
 * Body: { localHistory: [{ m, c, r, t }, ...], limit?, hydrate? }
 * Auth YO‘Q. DB’ga yozilmaydi — faqat kelgan tarix + trending blend.
 */
const postGuestByCategory = asyncHandler(async (req, res) => {
  const paged = req.body?.offset != null;
  const result = await getGuestRecommendationsByCategory({
    category: req.params.category,
    localHistory: req.body?.localHistory,
    limit: paged ? undefined : req.body?.limit ?? req.query?.limit,
    hydrate: !paged && req.body?.hydrate !== false && req.query?.hydrate !== 'false',
  });

  return sendSuccess(res, {
    data: paged ? await readWindowWithSwrFallback(result, req.body) : result,
  });
});

/**
 * POST /api/recommendations/progress
 * Body: { movieId, watchedSeconds, completionRate?, durationSec? }
 * Min 5 daqiqa (yoki qisqa film ~80%) → ko'rildi + max progress upsert.
 */
const postProgress = asyncHandler(async (req, res) => {
  const result = await reportMovieProgress(req.authUser._id, {
    movieId: req.body?.movieId ?? req.body?.id,
    watchedSeconds: req.body?.watchedSeconds,
    completionRate: req.body?.completionRate,
    durationSec: req.body?.durationSec,
    category: req.body?.category,
  });

  return sendSuccess(res, { data: result }, result.firstMark ? 201 : 200);
});

module.exports = {
  getProgressConfig,
  getWeeklyTopMovies,
  getChannelWeeklyTopMoviesHandler,
  getMonthlyTopMovies,
  getMostWatchedMovies,
  getByCategory,
  postGuestByCategory,
  postProgress,
};
