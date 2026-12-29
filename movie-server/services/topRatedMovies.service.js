'use strict';

const Movie = require('../models/Movie.model');
const { readCategoryWindow } = require('../recommendation/services/categoryWindow.service');

const MINIMUM_RATING = 5;
const TOP_RATED_RANKING_TTL_MS = 5 * 60 * 1000;
const ratingValue = (value) => (value != null && value !== '' && value !== 'none' ? Number(value) : 0);

let cachedRanking = null;
let cachedRankingExpiresAt = 0;
let inflightRanking = null;

function rankTopRatedMovies(movies) {
  return movies
    .filter((movie) => typeof movie.id === 'number' && typeof movie.categoryName === 'string')
    .map((movie) => {
      const ratings = [movie.ratingImdb, movie.ratingKinopoisk, movie.ratingNetflix].map(ratingValue);
      return { movieId: String(movie.id), ratings, score: Math.max(...ratings) };
    })
    .filter(({ ratings }) => ratings.some((rating) => rating > MINIMUM_RATING))
    .sort((first, second) => second.score - first.score)
    .map(({ movieId, score }, index) => ({ movieId, score, rank: index + 1 }));
}

async function loadTopRatedRanking() {
  const now = Date.now();
  if (cachedRanking && now < cachedRankingExpiresAt) {
    return cachedRanking;
  }
  if (inflightRanking) return inflightRanking;

  inflightRanking = Movie.find({}, {
    _id: 0, id: 1, categoryName: 1, ratingImdb: 1, ratingKinopoisk: 1, ratingNetflix: 1,
  }).sort({ id: 1 }).lean().then((candidates) => {
    const items = rankTopRatedMovies(candidates);
    cachedRanking = { items };
    cachedRankingExpiresAt = Date.now() + TOP_RATED_RANKING_TTL_MS;
    return cachedRanking;
  }).finally(() => {
    inflightRanking = null;
  });

  return inflightRanking;
}

async function getTopRatedMovieWindow(request) {
  const ranking = await loadTopRatedRanking();
  return readCategoryWindow(ranking, request);
}

module.exports = { getTopRatedMovieWindow, rankTopRatedMovies, loadTopRatedRanking };
