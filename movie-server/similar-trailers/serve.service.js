/**
 * .similar-trailers-list uchun ro‘yxat.
 * Kinolarni va tayyor didni o‘qiydi. Hech qayerga yozmaydi.
 *
 * @module similar-trailers/serve.service
 */

'use strict';

const { createHash } = require('node:crypto');
const Movie = require('../models/Movie.model');
const { badRequest } = require('../utils/errors');
const { collectMovieTrailers } = require('./catalog');
const { readTaste } = require('./taste.read');
const { assembleSimilarTrailers } = require('./assemble');

const hasAccount = (userId) => userId != null && userId !== '';

/**
 * @param {Object} trailer
 * @param {Object|undefined} movie
 * @returns {Object}
 */
const toPublicTrailer = (trailer, movie) => ({
  id: trailer.id,
  trailers: trailer.trailers ?? null,
  trillerimg: trailer.trillerimg || movie?.homeImg?.uz || movie?.homeImg?.ru || '',
  title: trailer.title ?? null,
  text: trailer.text ?? null,
  like: trailer.like ?? '',
  dislike: trailer.dislike ?? '',
  typeTrailers: trailer.typeTrailers ?? '',
  movieId: trailer.movieId,
  trailerIndex: trailer.trailerIndex,
  movieTitle: movie?.title ?? null,
  channelId: movie?.channelId ?? '',
  rating: movie?.rating ?? null,
  ratingImdb: movie?.ratingImdb ?? null,
  ratingKinopoisk: movie?.ratingKinopoisk ?? null,
  createdAt: movie?.createdAt ?? null,
});

/**
 * @param {Array<Object>} movies
 * @param {Object} taste
 * @returns {Array<Object>}
 */
const buildSimilarTrailerList = (movies, taste) => {
  const meta = new Map(
    (movies || []).map((movie) => [Number(movie?.id), movie])
  );
  return assembleSimilarTrailers(collectMovieTrailers(movies), taste).map((trailer) =>
    toPublicTrailer(trailer, meta.get(Number(trailer.movieId)))
  );
};

const MOVIES_TTL_MS = 2 * 60 * 1000;
const MOVIES_STALE_MS = 10 * 60 * 1000;
let cachedMovies = null;
let inflightMovies = null;

const SIMILAR_TRAILER_MOVIE_CAP = 600;

const refreshMovies = () => {
  if (inflightMovies) return inflightMovies;
  inflightMovies = Movie.find({
    trailersVideo: { $type: 'array' },
    'trailersVideo.0': { $exists: true },
  })
    .select({
      _id: 0,
      id: 1,
      channelId: 1,
      title: 1,
      rating: 1,
      ratingImdb: 1,
      ratingKinopoisk: 1,
      filterGenre: 1,
      filterCountry: 1,
      actors: 1,
      trailersVideo: 1,
      homeImg: 1,
      createdAt: 1,
    })
    .sort({ createdAt: -1, id: -1 })
    .limit(SIMILAR_TRAILER_MOVIE_CAP)
    .lean()
    .then((rows) => {
      const now = Date.now();
      cachedMovies = {
        rows,
        expiresAt: now + MOVIES_TTL_MS,
        staleUntil: now + MOVIES_STALE_MS,
      };
      return rows;
    })
    .finally(() => {
      inflightMovies = null;
    });
  return inflightMovies;
};

const loadMovies = async () => {
  const now = Date.now();
  if (cachedMovies && now < cachedMovies.staleUntil) {
    if (now >= cachedMovies.expiresAt) {
      refreshMovies().catch(() => {});
    }
    return cachedMovies.rows;
  }
  return refreshMovies();
};

const SNAPSHOT_TTL_MS = 2 * 60 * 1000;
const MAX_SNAPSHOTS = 200;
const snapshotCache = new Map();
const inflightSnapshots = new Map();

const viewerSnapshotKey = (input = {}) => {
  if (hasAccount(input.userId)) {
    return `account:${String(input.userId)}`;
  }
  const history = Array.isArray(input.localHistory) ? input.localHistory : [];
  const digest = createHash('sha256').update(JSON.stringify(history)).digest('hex');
  return `guest:${digest}`;
};

const rememberSnapshot = (key, items) => {
  if (snapshotCache.size >= MAX_SNAPSHOTS) {
    const oldestKey = snapshotCache.keys().next().value;
    if (oldestKey !== undefined) snapshotCache.delete(oldestKey);
  }
  snapshotCache.set(key, {
    items,
    expiresAt: Date.now() + SNAPSHOT_TTL_MS,
  });
};

/**
 * Hisob bo‘lsa faqat hisob. Mehmon local tarixi akkauntga yozilmaydi.
 *
 * @param {{ userId?: *, localHistory?: unknown }} [input]
 * @returns {Promise<Array<Object>>}
 */
const serveSimilarTrailers = async (input = {}) => {
  const key = viewerSnapshotKey(input);
  const cached = snapshotCache.get(key);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.items;
  }

  if (inflightSnapshots.has(key)) {
    return inflightSnapshots.get(key);
  }

  const job = (async () => {
    const movies = await loadMovies();
    const taste = hasAccount(input.userId)
      ? await readTaste({ userId: input.userId })
      : await readTaste({ localHistory: input.localHistory });

    if (!taste || taste.ok === false) {
      throw badRequest(taste?.error || 'Did o‘qilmadi');
    }

    const items = buildSimilarTrailerList(movies, taste);
    rememberSnapshot(key, items);
    return items;
  })().finally(() => {
    inflightSnapshots.delete(key);
  });

  inflightSnapshots.set(key, job);
  return job;
};

module.exports = {
  serveSimilarTrailers,
  buildSimilarTrailerList,
};
