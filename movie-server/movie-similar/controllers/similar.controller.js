/**
 * GET /api/movies/:movieId/similar
 * Faqat movie_similar_cache. Real-time engine chaqirilmaydi.
 * Auth shart emas (userdan mustaqil).
 *
 * @module movie-similar/controllers/similar.controller
 */

'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const crypto = require('crypto');
const { badRequest, createHttpError } = require('../../utils/errors');
const { sendSuccess } = require('../../utils/response');
const { similarityWeights } = require('../config/similarityWeights');
const { toMovieId } = require('../repositories/catalog.read');
const { listSimilarWithMovies, listSimilarCacheRows, hydrateSimilarRows } = require('../repositories/similarCache.repository');

const toCards = (rows) => rows.filter((row) => row.movie).map((row) => ({
  ...row.movie,
  similarMeta: { position: row.position, layer: row.layer, score: row.score },
}));

const FILTER_FIELDS = {
  _id: 0, id: 1, category: 1, filterCountry: 1, filterGenre: 1, ageRestriction: 1, rating: 1,
};
const CARD_FIELDS = {
  ...FILTER_FIELDS, title: 1, homeImg: 1, specs: 1, categoryName: 1,
};

const readRanked = async (movieId) => {
  const rows = await listSimilarCacheRows(movieId, { limit: 100 });
  const seen = new Set([movieId]);
  return rows.filter(({ similarMovieId }) => {
    if (seen.has(similarMovieId)) return false;
    seen.add(similarMovieId);
    return true;
  });
};

const getSimilarMovies = asyncHandler(async (req, res) => {
  const movieId = toMovieId(req.params.movieId);
  if (movieId == null) {
    return sendSuccess(res, {
      data: { movieId: null, movies: [], total: 0 },
    });
  }

  const queryLimit = Number(req.query.limit);
  const limit =
    Number.isFinite(queryLimit) && queryLimit > 0
      ? Math.max(1, Math.min(Math.floor(queryLimit), 100))
      : similarityWeights.limit;

  if (req.query.view === 'filters') {
    const ranked = await readRanked(movieId);
    const movies = (await hydrateSimilarRows(ranked, FILTER_FIELDS)).map((row) => row.movie).filter(Boolean);
    return sendSuccess(res, { data: { movies } });
  }

  if (req.query.offset != null) {
    const offset = Number(req.query.offset);
    if (!Number.isSafeInteger(offset) || offset < 0) throw badRequest('Invalid similar movie offset');
    const ranked = await readRanked(movieId);
    const version = crypto.createHash('sha256')
      .update(JSON.stringify(ranked.map(({ similarMovieId, position, layer, score }) => [similarMovieId, position, layer, score])))
      .digest('hex');
    if (req.query.version && req.query.version !== version) {
      throw createHttpError(409, 'Similar movies changed');
    }
    const excluded = new Set(String(req.query.exclude ?? '').split(',').filter(Boolean).map(Number));
    const window = [];
    let nextOffset = offset;
    while (nextOffset < ranked.length && window.length < limit) {
      const row = ranked[nextOffset++];
      if (!excluded.has(row.similarMovieId)) window.push(row);
    }
    const movies = toCards(await hydrateSimilarRows(window, CARD_FIELDS));
    const remaining = ranked.slice(nextOffset).filter((row) => !excluded.has(row.similarMovieId)).length;
    return sendSuccess(res, {
      data: { movieId, movies, total: ranked.length, version, nextOffset, remaining, hasMore: remaining > 0 },
    });
  }

  const rows = await listSimilarWithMovies(movieId, { limit });
  const movies = toCards(rows);

  return sendSuccess(res, {
    data: {
      movieId,
      movies,
      total: movies.length,
    },
  });
});

module.exports = {
  getSimilarMovies,
};
