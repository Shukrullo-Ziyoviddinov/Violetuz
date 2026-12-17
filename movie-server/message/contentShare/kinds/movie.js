'use strict';

const Movie = require('../../../models/Movie.model');
const { badRequest, notFound } = require('../../../utils/errors');

const MOVIE_SELECT = 'id title homeImg category rating ageRestriction specs';

const locOf = (value, max) => ({
  uz: String(value?.uz || '').trim().slice(0, max),
  ru: String(value?.ru || '').trim().slice(0, max),
});

const yearOf = (specs) => {
  const year = specs?.year;
  if (year == null || year === '') return '';
  return String(year).trim();
};

const countriesOf = (specs) => {
  if (Array.isArray(specs?.countries)) return specs.countries.filter(Boolean).join(', ');
  return String(specs?.countries || '').trim();
};

const metaOf = (specs) => {
  const year = yearOf(specs);
  const countries = countriesOf(specs);
  const uz = [year ? `${year}-yil` : '', countries].filter(Boolean).join(' ').slice(0, 160);
  const ru = [year ? `${year} год` : '', countries].filter(Boolean).join(' ').slice(0, 160);
  return { uz, ru };
};

const ratingOf = (value) => {
  if (value == null || value === '' || value === 'none') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const ageOf = (value) => {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const snapshotMovie = (movie) => {
  const id = String(movie?.id || '').trim();
  const title = locOf(movie?.title, 160);
  if (!id || !(title.uz || title.ru)) return null;
  const rating = ratingOf(movie.rating);
  const age = ageOf(movie.ageRestriction);
  return {
    kind: 'movie',
    id,
    path: `/movie/${id}`.slice(0, 180),
    title,
    poster: locOf(movie?.homeImg, 500),
    meta: metaOf(movie?.specs),
    ...(age == null ? {} : { age }),
    ...(rating == null ? {} : { rating }),
    badge: String(movie?.category || '') === 'anonslar' ? 'soon' : 'fhd',
  };
};

const resolveMovieShare = async (raw) => {
  const numericId = Number(raw?.id);
  if (!Number.isInteger(numericId) || numericId <= 0) throw badRequest('Kino noto‘g‘ri');
  const movie = await Movie.findOne({ id: numericId }).select(MOVIE_SELECT).lean();
  if (!movie) throw notFound('Kino topilmadi');
  const card = snapshotMovie(movie);
  if (!card) throw badRequest('Kino yuborilmaydi');
  return card;
};

module.exports = {
  snapshotMovie,
  resolveMovieShare,
  MOVIE_SELECT,
};
