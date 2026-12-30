/**
 * HTTP handlers for music recommendation routes.
 *
 * @module recommendation-music/controllers
 */

'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const {
  readPaginationParams,
  paginateArray,
} = require('../../utils/paginateFeed');
const { hydrateMusicWindowRows } = require('../../utils/hydrateMusicWindow');
const { scoringWeights } = require('../config/scoringWeights');
const { getRecommendationsByCategory } = require('../services/serve.service');
const { reportMusicProgress } = require('../services/progress.service');
const {
  getGuestRecommendationsByCategory,
} = require('../services/guestRecommendations.service');
const {
  getWeeklyTopMusicFromListenEvents,
} = require('../services/weeklyTopMusicRead.service');
const {
  getChannelWeeklyTopMusic,
} = require('../services/channelWeeklyTopMusic.service');
const {
  getMonthlyTopMusicFromListenEvents,
} = require('../services/monthlyTopMusicRead.service');
const {
  getTopMusicChartsFromListenEvents,
} = require('../services/topMusicChartsRead.service');
const {
  getPopularAlbumsFromListenEvents,
} = require('../services/popularAlbumsRead.service');
const {
  getPopularClipsFromListenEvents,
} = require('../services/popularClipsRead.service');
const {
  getMostListenedMusicFromListenEvents,
} = require('../services/mostListenedMusicRead.service');

/**
 * GET /api/music-recommendations/config/progress
 */
const getProgressConfig = asyncHandler(async (_req, res) => {
  const progress = scoringWeights.progress || {};
  return sendSuccess(res, {
    data: {
      minListenedSeconds: progress.minListenedSeconds ?? 10,
      shortCompleteRatio: progress.shortCompleteRatio ?? 0.8,
      affinityMinDelta: progress.affinityMinDelta ?? 0.1,
      likeEnabledTypes: [...(scoringWeights.likeEnabledTypes || [])],
    },
  });
});

/**
 * GET /api/music-recommendations/weekly-top
 * Public. Faqat ListenEvent o‘qiydi — progress/affinity yozilmaydi.
 */
const getWeeklyTopMusic = asyncHandler(async (req, res) => {
  const hasOffset = req.query?.offset !== undefined;
  const result = await getWeeklyTopMusicFromListenEvents({
    limit: hasOffset ? req.query?.totalLimit : req.query?.limit,
  });

  if (hasOffset) {
    const { offset, limit, version } = readPaginationParams(req.query);
    const page = paginateArray(result.items, { offset, limit, version });
    const hydrated = await hydrateMusicWindowRows(page.items, 'music');
    return sendSuccess(res, {
      data: { ...result, ...page, items: hydrated.items, artists: hydrated.artists },
    });
  }

  return sendSuccess(res, { data: result });
});

/**
 * GET /api/music-recommendations/weekly-top/channel/:channelId
 * Umumiy haftalik tartib. Ro‘yxatdan oldin faqat shu kanal qo‘shiqlari qoladi.
 */
const getChannelWeeklyTopMusicHandler = asyncHandler(async (req, res) => {
  const hasOffset = req.query?.offset !== undefined;
  const result = await getChannelWeeklyTopMusic({
    channelId: req.params.channelId,
  });

  if (hasOffset) {
    const { offset, limit, version } = readPaginationParams(req.query, {}, 6);
    const page = paginateArray(result.items, { offset, limit, version });
    const hydrated = await hydrateMusicWindowRows(page.items, 'music');
    return sendSuccess(res, {
      data: {
        ...result,
        ...page,
        items: hydrated.items,
        artists: hydrated.artists,
      },
    });
  }

  return sendSuccess(res, { data: result });
});

/**
 * GET /api/music-recommendations/monthly-top
 * Public. Hafta bilan bir xil ranker, oyna 30 kun. Yozuv yo‘q.
 */
const getMonthlyTopMusic = asyncHandler(async (req, res) => {
  const hasOffset = req.query?.offset !== undefined;
  const result = await getMonthlyTopMusicFromListenEvents({
    limit: hasOffset ? req.query?.totalLimit : req.query?.limit,
  });

  if (hasOffset) {
    const { offset, limit, version } = readPaginationParams(req.query);
    const page = paginateArray(result.items, { offset, limit, version });
    const hydrated = await hydrateMusicWindowRows(page.items, 'music');
    return sendSuccess(res, {
      data: { ...result, ...page, items: hydrated.items, artists: hydrated.artists },
    });
  }

  return sendSuccess(res, { data: result });
});

/**
 * GET /api/music-recommendations/top-charts
 * Public. Hafta + oy bir so‘rovda (parallel compose). Yozuv yo‘q.
 */
const getTopMusicCharts = asyncHandler(async (req, res) => {
  const result = await getTopMusicChartsFromListenEvents({
    limit: req.query?.limit,
  });

  return sendSuccess(res, { data: result });
});

/**
 * GET /api/music-recommendations/popular-albums
 * Public. ListenEvent album, oyna 30 kun, limit 20. Yozuv yo‘q.
 */
const getPopularAlbums = asyncHandler(async (req, res) => {
  const hasOffset = req.query?.offset !== undefined;
  const result = await getPopularAlbumsFromListenEvents({
    limit: hasOffset ? req.query?.totalLimit : req.query?.limit,
  });

  if (hasOffset) {
    const { offset, limit, version } = readPaginationParams(req.query);
    const page = paginateArray(result.items, { offset, limit, version });
    const hydrated = await hydrateMusicWindowRows(page.items, 'album');
    return sendSuccess(res, {
      data: { ...result, ...page, items: hydrated.items, artists: hydrated.artists },
    });
  }

  return sendSuccess(res, { data: result });
});

/**
 * GET /api/music-recommendations/popular-clips
 * Public. ListenEvent clip, oyna 30 kun, limit 20. Yozuv yo‘q.
 */
const getPopularClips = asyncHandler(async (req, res) => {
  const hasOffset = req.query?.offset !== undefined;
  const result = await getPopularClipsFromListenEvents({
    limit: hasOffset ? req.query?.totalLimit : req.query?.limit,
  });

  if (hasOffset) {
    const { offset, limit, version } = readPaginationParams(req.query);
    const page = paginateArray(result.items, { offset, limit, version });
    const hydrated = await hydrateMusicWindowRows(page.items, 'clip');
    return sendSuccess(res, {
      data: { ...result, ...page, items: hydrated.items, artists: hydrated.artists },
    });
  }

  return sendSuccess(res, { data: result });
});

/**
 * GET /api/music-recommendations/most-listened
 * Public. Oxirgi 7 kun, limit 20. Yozuv yo‘q, oyna suriladi.
 */
const getMostListenedMusic = asyncHandler(async (req, res) => {
  const hasOffset = req.query?.offset !== undefined;
  const result = await getMostListenedMusicFromListenEvents({
    limit: hasOffset ? req.query?.totalLimit : req.query?.limit,
  });

  if (hasOffset) {
    const { offset, limit, version } = readPaginationParams(req.query);
    const page = paginateArray(result.items, { offset, limit, version });
    const hydrated = await hydrateMusicWindowRows(page.items, 'music');
    return sendSuccess(res, {
      data: { ...result, ...page, items: hydrated.items, artists: hydrated.artists },
    });
  }

  return sendSuccess(res, { data: result });
});

/**
 * GET /api/music-recommendations/:categoryNameMusic?limit=&lazy=&contentType=
 */
const getByCategory = asyncHandler(async (req, res) => {
  const hasOffset = req.query?.offset !== undefined;
  const result = await getRecommendationsByCategory({
    userId: req.authUser._id,
    category: req.params.categoryNameMusic,
    contentType: req.query?.contentType ?? req.query?.type,
    limit: hasOffset ? req.query?.totalLimit : req.query?.limit,
    hydrate: !hasOffset && req.query?.hydrate !== 'false',
    lazy: hasOffset ? false : req.query?.lazy,
  });

  if (hasOffset) {
    const { offset, limit, version } = readPaginationParams(req.query);
    const page = paginateArray(result.items || [], { offset, limit, version });
    const hydrated = await hydrateMusicWindowRows(
      page.items,
      req.query?.contentType ?? req.query?.type ?? 'music'
    );
    return sendSuccess(res, {
      data: { ...result, ...page, items: hydrated.items, artists: hydrated.artists },
    });
  }

  return sendSuccess(res, { data: result });
});

/**
 * POST /api/music-recommendations/:categoryNameMusic/guest
 * Body: { localHistory: [{ m, c, ct, r, t }], contentType?, limit?, hydrate? }
 * Auth YO‘Q. DB yozuv yo‘q.
 */
const postGuestByCategory = asyncHandler(async (req, res) => {
  const hasOffset = req.query?.offset !== undefined || req.body?.offset !== undefined;
  const result = await getGuestRecommendationsByCategory({
    category: req.params.categoryNameMusic,
    contentType:
      req.body?.contentType ?? req.query?.contentType ?? req.query?.type,
    localHistory: req.body?.localHistory,
    limit: hasOffset
      ? (req.body?.totalLimit ?? req.query?.totalLimit)
      : (req.body?.limit ?? req.query?.limit),
    hydrate: !hasOffset && req.body?.hydrate !== false && req.query?.hydrate !== 'false',
  });

  if (hasOffset) {
    const { offset, limit, version } = readPaginationParams(req.query, req.body);
    const page = paginateArray(result.items || [], { offset, limit, version });
    const hydrated = await hydrateMusicWindowRows(
      page.items,
      req.body?.contentType ?? req.query?.contentType ?? req.query?.type ?? 'music'
    );
    return sendSuccess(res, {
      data: { ...result, ...page, items: hydrated.items, artists: hydrated.artists },
    });
  }

  return sendSuccess(res, { data: result });
});

/**
 * POST /api/music-recommendations/progress
 */
const postProgress = asyncHandler(async (req, res) => {
  const result = await reportMusicProgress(req.authUser._id, {
    contentType: req.body?.contentType ?? req.body?.type,
    contentId: req.body?.contentId ?? req.body?.id,
    listenedSeconds: req.body?.listenedSeconds ?? req.body?.watchedSeconds,
    completionRate: req.body?.completionRate,
    durationSec: req.body?.durationSec,
    category: req.body?.category ?? req.body?.categoryNameMusic,
    trackId: req.body?.trackId ?? req.body?.albumSongId ?? req.body?.songId,
    trackListenedSeconds: req.body?.trackListenedSeconds,
    albumDurationSec: req.body?.albumDurationSec,
  });

  return sendSuccess(res, { data: result }, result.firstMark ? 201 : 200);
});

module.exports = {
  getProgressConfig,
  getWeeklyTopMusic,
  getChannelWeeklyTopMusicHandler,
  getMonthlyTopMusic,
  getTopMusicCharts,
  getPopularAlbums,
  getPopularClips,
  getMostListenedMusic,
  getByCategory,
  postGuestByCategory,
  postProgress,
};
