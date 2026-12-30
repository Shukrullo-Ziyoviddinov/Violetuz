/**
 * Hozir trendda — faqat WatchEvent o‘qish.
 * Pipeline weekly moduldan (`readWeeklyMovieWatchStats`), tartib weekly ranker.
 * Bu fayl faqat 7 kunlik suriluvchi oyna va limit 20 beradi.
 * Progress, affinity, ContentView ga yozilmaydi. Tomosha yozuvi o‘chirilmaydi.
 * Katalogda yo‘q (o‘chirilgan) movieId lar rankga kirmaydi.
 *
 * @module recommendation/services/mostWatchedMoviesRead.service
 */

'use strict';

const Movie = require('../../models/Movie.model');
const { mostWatchedMoviesConfig } = require('../config/mostWatchedMovies.config');
const { readWeeklyMovieWatchStats } = require('./weeklyTopMoviesRead.service');
const { rankWeeklyTopMovies } = require('../utils/weeklyTopMoviesRanker');

/** Kanal trendi. Umumiy topLimit (20) ga tegmaydi. */
const CHANNEL_TOP_LIMIT = 10;

const MOST_WATCHED_CARD_PROJECTION = {
  _id: 0,
  id: 1,
  channelId: 1,
  title: 1,
  titleImg: 1,
  homeImg: 1,
  category: 1,
  categoryName: 1,
  rating: 1,
  ratingImdb: 1,
  ratingKinopoisk: 1,
  ratingNetflix: 1,
  ageRestriction: 1,
  specs: 1,
  genre: 1,
  filterGenre: 1,
  filterCountry: 1,
  movieStudios: 1,
};

/**
 * @param {Array<{ movieId?: unknown }>} stats
 * @param {string} [channelId] berilsa faqat shu kanal kinolari qoladi
 * @returns {Promise<Array<{ movieId?: unknown }>>}
 */
const keepStatsWithLiveMovies = async (stats, channelId = '') => {
  const rows = Array.isArray(stats) ? stats : [];
  if (rows.length === 0) return [];

  const idNums = [];
  const seen = new Set();
  for (const row of rows) {
    const n = Number(row?.movieId);
    if (!Number.isFinite(n) || seen.has(n)) continue;
    seen.add(n);
    idNums.push(n);
  }
  if (idNums.length === 0) return [];

  const query = { id: { $in: idNums } };
  const channel = String(channelId || '').trim();
  if (channel) query.channelId = channel;

  const docs = await Movie.find(query)
    .select({ id: 1, _id: 0 })
    .lean();
  const live = new Set((docs || []).map((d) => String(d.id)));

  return rows.filter((row) => live.has(String(row?.movieId ?? '')));
};

const hydrateMostWatchedMovies = async (rankedRows = []) => {
  if (!Array.isArray(rankedRows) || rankedRows.length === 0) return [];
  const idNums = [];
  const seen = new Set();
  for (const row of rankedRows) {
    const n = Number(row?.movieId);
    if (!Number.isSafeInteger(n) || n <= 0 || seen.has(n)) continue;
    seen.add(n);
    idNums.push(n);
  }
  if (!idNums.length) return [];

  const docs = await Movie.find({ id: { $in: idNums } })
    .select(MOST_WATCHED_CARD_PROJECTION)
    .lean();
  const byId = new Map((docs || []).map((doc) => [String(doc.id), doc]));
  return rankedRows
    .map((row) => {
      const card = byId.get(String(row.movieId));
      if (!card) return null;
      return {
        ...card,
        movieId: String(card.id),
        viewCount: row.viewCount,
        watchedSeconds: row.watchedSeconds,
        rank: row.rank,
      };
    })
    .filter(Boolean);
};

/**
 * Read + same ranker. Writes nothing. Oyna configdan, query oyna o‘zgartirmaydi.
 *
 * @param {{ now?: Date, limit?: number, channelId?: string, hydrate?: boolean }} [opts]
 */
const getMostWatchedMoviesFromWatchEvents = async (opts = {}) => {
  const now = opts.now instanceof Date ? opts.now : new Date();
  const windowDays = mostWatchedMoviesConfig.windowDays;
  const requested = Number(opts.limit);
  const limit =
    Number.isFinite(requested) && requested > 0
      ? requested
      : mostWatchedMoviesConfig.topLimit;
  const channelId = String(opts.channelId || '').trim();
  const rankLimit = channelId ? Math.min(limit, CHANNEL_TOP_LIMIT) : limit;

  const stats = await readWeeklyMovieWatchStats({ now, windowDays });
  const liveStats = await keepStatsWithLiveMovies(stats, channelId);
  const ranked = rankWeeklyTopMovies(liveStats, {
    limit: rankLimit,
    minViews: mostWatchedMoviesConfig.minViews,
    maxLimit: mostWatchedMoviesConfig.topMaxLimit,
  });
  const movies = opts.hydrate ? await hydrateMostWatchedMovies(ranked) : ranked;

  return {
    movies,
    windowDays,
    limit: channelId ? CHANNEL_TOP_LIMIT : mostWatchedMoviesConfig.topLimit,
    minViews: mostWatchedMoviesConfig.minViews,
    source: movies.length ? 'most_watched_movies' : 'empty',
  };
};

module.exports = {
  getMostWatchedMoviesFromWatchEvents,
  keepStatsWithLiveMovies,
  hydrateMostWatchedMovies,
};
