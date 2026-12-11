'use strict';

const Movie = require('../models/Movie.model');
const { readCategoryWindow } = require('../recommendation/services/categoryWindow.service');

const MINIMUM_RATING = 5;
const ratingValue = (value) => (value != null && value !== '' && value !== 'none' ? Number(value) : 0);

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

async function getTopRatedMovieWindow(request) {
  const candidates = await Movie.find({}, {
    _id: 0, id: 1, categoryName: 1, ratingImdb: 1, ratingKinopoisk: 1, ratingNetflix: 1,
  }).sort({ id: 1 }).lean();
  return readCategoryWindow({ items: rankTopRatedMovies(candidates) }, request);
}

module.exports = { getTopRatedMovieWindow, rankTopRatedMovies };
