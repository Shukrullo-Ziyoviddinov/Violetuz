'use strict';

const Movie = require('../../../models/Movie.model');
const { badRequest, notFound } = require('../../../utils/errors');

const MOVIE_TRAILER_SELECT = 'id title homeImg trailersVideo';

const locOf = (value, max) => ({
  uz: String(value?.uz || '').trim().slice(0, max),
  ru: String(value?.ru || '').trim().slice(0, max),
});

const locStr = (value, max) => {
  const text = String(value || '').trim().slice(0, max);
  return { uz: text, ru: text };
};

const parseTrailerKey = (rawId) => {
  const text = String(rawId || '').trim();
  const match = /^(\d+)-(\d+)$/.exec(text);
  if (!match) return null;
  const movieId = Number(match[1]);
  const trailerId = Number(match[2]);
  if (!Number.isInteger(movieId) || movieId <= 0) return null;
  if (!Number.isInteger(trailerId) || trailerId <= 0) return null;
  return { movieId, trailerId, key: `${movieId}-${trailerId}` };
};

const snapshotTrailer = (movie, trailer) => {
  const movieId = String(movie?.id || '').trim();
  const trailerId = String(trailer?.id || '').trim();
  if (!movieId || !trailerId) return null;
  const movieTitle = locOf(movie?.title, 160);
  const trailerTitle = locOf(trailer?.title, 160);
  const title = trailerTitle.uz || trailerTitle.ru ? trailerTitle : movieTitle;
  if (!(title.uz || title.ru)) return null;
  const img = String(trailer?.trillerimg || '').trim();
  const poster = img ? locStr(img, 500) : locOf(movie?.homeImg, 500);
  const meta = (trailerTitle.uz || trailerTitle.ru) && (movieTitle.uz || movieTitle.ru)
    ? movieTitle
    : { uz: '', ru: '' };
  return {
    kind: 'trailer',
    id: `${movieId}-${trailerId}`,
    path: `/movie/${movieId}/trailer?trailerId=${trailerId}`.slice(0, 180),
    title,
    poster,
    meta,
  };
};

const resolveTrailerShare = async (raw) => {
  const parsed = parseTrailerKey(raw?.id);
  if (!parsed) throw badRequest('Treyler noto‘g‘ri');
  const movie = await Movie.findOne({ id: parsed.movieId }).select(MOVIE_TRAILER_SELECT).lean();
  if (!movie) throw notFound('Treyler topilmadi');
  const list = Array.isArray(movie.trailersVideo) ? movie.trailersVideo : [];
  const trailer = list.find((item) => Number(item?.id) === parsed.trailerId);
  if (!trailer) throw notFound('Treyler topilmadi');
  const card = snapshotTrailer(movie, trailer);
  if (!card) throw badRequest('Treyler yuborilmaydi');
  return card;
};

module.exports = {
  parseTrailerKey,
  snapshotTrailer,
  resolveTrailerShare,
  MOVIE_TRAILER_SELECT,
};
