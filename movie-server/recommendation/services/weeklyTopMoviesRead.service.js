/**
 * Haftaning top filmlari — faqat WatchEvent o‘qish.
 * Progress, affinity, ContentView ga yozilmaydi.
 *
 * Eventdagi watchedSeconds = o‘sha paytdagi progress maksimumi (sessiya deltasi emas).
 * Shu sabab bir user×film uchun oynadagi $max olinadi, keyin userlar bo‘yicha yig‘iladi.
 * viewCount = distinct userId (qayta ko‘rish +1 emas).
 *
 * @module recommendation/services/weeklyTopMoviesRead.service
 */

'use strict';

const { WatchEvent } = require('../models');
const { weeklyTopMoviesConfig } = require('../config/weeklyTopMovies.config');
const { rankWeeklyTopMovies } = require('../utils/weeklyTopMoviesRanker');

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * @param {Date} since
 * @param {Date} now
 * @returns {object[]}
 */
const buildWeeklyMovieWatchPipeline = (since, now) => [
  {
    $match: {
      watchedAt: { $gte: since, $lte: now },
      movieId: { $type: 'string', $ne: '' },
      userId: { $exists: true, $ne: null },
    },
  },
  {
    $group: {
      _id: { movieId: '$movieId', userId: '$userId' },
      watchedSeconds: { $max: '$watchedSeconds' },
    },
  },
  {
    $group: {
      _id: '$_id.movieId',
      viewCount: { $sum: 1 },
      watchedSeconds: { $sum: '$watchedSeconds' },
    },
  },
  {
    $project: {
      _id: 0,
      movieId: '$_id',
      viewCount: 1,
      watchedSeconds: 1,
    },
  },
];

const WEEKLY_STATS_CACHE_TTL_MS = 60_000;
const weeklyStatsCache = new Map();
const weeklyStatsInflight = new Map();

/**
 * @param {{ now?: Date, windowDays?: number }} [opts]
 * @returns {Promise<Array<{ movieId: string, viewCount: number, watchedSeconds: number }>>}
 */
const readWeeklyMovieWatchStats = async (opts = {}) => {
  const hasCustomClock = opts.now instanceof Date;
  const now = hasCustomClock ? opts.now : new Date();
  const windowDaysRaw = Number(opts.windowDays);
  const windowDays =
    Number.isFinite(windowDaysRaw) && windowDaysRaw > 0
      ? windowDaysRaw
      : weeklyTopMoviesConfig.weeklyWindowDays;

  if (!hasCustomClock) {
    const cacheKey = String(windowDays);
    const nowMs = now.getTime();
    const hit = weeklyStatsCache.get(cacheKey);
    if (hit && nowMs < hit.expiresAt) {
      return hit.rows;
    }
    if (weeklyStatsInflight.has(cacheKey)) {
      return weeklyStatsInflight.get(cacheKey);
    }
    const since = new Date(nowMs - windowDays * MS_PER_DAY);
    const pending = WatchEvent.aggregate(buildWeeklyMovieWatchPipeline(since, now))
      .then((rows) => {
        const list = Array.isArray(rows) ? rows : [];
        weeklyStatsCache.set(cacheKey, {
          rows: list,
          expiresAt: Date.now() + WEEKLY_STATS_CACHE_TTL_MS,
        });
        return list;
      })
      .finally(() => {
        weeklyStatsInflight.delete(cacheKey);
      });
    weeklyStatsInflight.set(cacheKey, pending);
    return pending;
  }

  const since = new Date(now.getTime() - windowDays * MS_PER_DAY);
  const rows = await WatchEvent.aggregate(buildWeeklyMovieWatchPipeline(since, now));
  return Array.isArray(rows) ? rows : [];
};

/**
 * Read + rank. Writes nothing.
 *
 * @param {{ now?: Date, windowDays?: number, limit?: number, minViews?: number }} [opts]
 */
const getWeeklyTopMoviesFromWatchEvents = async (opts = {}) => {
  const now = opts.now instanceof Date ? opts.now : new Date();
  const windowDaysRaw = Number(opts.windowDays);
  const windowDays =
    Number.isFinite(windowDaysRaw) && windowDaysRaw > 0
      ? windowDaysRaw
      : weeklyTopMoviesConfig.weeklyWindowDays;

  const stats = await readWeeklyMovieWatchStats({ now, windowDays });
  const movies = rankWeeklyTopMovies(stats, {
    limit: opts.limit,
    minViews: opts.minViews,
  });

  return {
    movies,
    windowDays,
    limit: weeklyTopMoviesConfig.topLimit,
    minViews: weeklyTopMoviesConfig.minViews,
    source: movies.length ? 'weekly_top_movies' : 'empty',
  };
};

module.exports = {
  buildWeeklyMovieWatchPipeline,
  readWeeklyMovieWatchStats,
  getWeeklyTopMoviesFromWatchEvents,
};
