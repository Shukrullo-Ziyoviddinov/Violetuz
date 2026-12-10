'use strict';

const { createHash } = require('node:crypto');
const { createHttpError } = require('../../utils/errors');
const { findMoviesByIdsPreserveOrder } = require('../repositories/movieProjection.repository');

const ratingFields = new Set(['rating', 'ratingImdb', 'ratingKinopoisk', 'ratingNetflix']);
const cardFields = {
  id: 1, title: 1, homeImg: 1, category: 1, rating: 1, ageRestriction: 1,
  'specs.year': 1, 'specs.countries': 1,
};

async function readCategoryWindow(ranking, request, readMovies = findMoviesByIdsPreserveOrder) {
  const offset = Math.max(0, parseInt(request.offset, 10) || 0);
  const limit = Math.min(40, Math.max(1, parseInt(request.limit, 10) || 10));
  const filters = request.filters || {};
  const genres = Array.isArray(filters.genres) ? filters.genres : [];
  const ratingField = ratingFields.has(filters.ratingType) ? filters.ratingType : 'rating';
  const hasRating = filters.rating != null && filters.rating !== '';
  let ranked = ranking.items;
  if (hasRating || filters.country != null || filters.age != null || genres.length) {
    const fields = { id: 1, category: 1, filterCountry: 1, filterGenre: 1, ageRestriction: 1, [ratingField]: 1 };
    const movies = await readMovies(ranked.map((item) => item.movieId), fields);
    const matching = new Set(movies.filter((movie) => {
      const rating = movie[ratingField];
      return (!hasRating || (rating != null && rating !== '' &&
        !(ratingField === 'rating' && movie.category === 'anonslar') && Number(rating) === Number(filters.rating))) &&
        (filters.country == null || movie.filterCountry === filters.country) &&
        (filters.age == null || movie.ageRestriction === filters.age) &&
        (!genres.length || genres.some((genre) => movie.filterGenre?.includes(genre)));
    }).map((movie) => String(movie.id)));
    ranked = ranked.filter((item) => matching.has(String(item.movieId)));
  }
  const version = createHash('sha256').update(JSON.stringify(ranked.map((item) => item.movieId))).digest('hex');
  if (request.version && request.version !== version) {
    throw createHttpError(409, 'Recommendations changed; refresh recommendations');
  }
  let nextOffset = offset;
  const movies = [];
  while (movies.length < limit && nextOffset < ranked.length) {
    const items = ranked.slice(nextOffset, nextOffset + limit - movies.length);
    const docs = await readMovies(items.map((item) => item.movieId), cardFields);
    const byId = new Map(docs.map((movie) => [String(movie.id), movie]));
    for (const item of items) {
      const movie = byId.get(String(item.movieId));
      if (!movie) continue;
      movies.push({
        ...movie,
        recommendationScore: item.score ?? null,
        recommendationRank: item.rank ?? null,
      });
    }
    nextOffset += items.length;
  }
  return { movies, nextOffset, hasMore: nextOffset < ranked.length, version };
}

module.exports = { readCategoryWindow };
