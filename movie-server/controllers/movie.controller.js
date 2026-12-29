const movieService = require('../services/movie.service');
const { sendSuccess } = require('../utils/response');
const { attachDocLikeCounts } = require('../utils/reactionCounts');
const { badRequest } = require('../utils/errors');
const { getTopRatedMovieWindow } = require('../services/topRatedMovies.service');
const { getMovieSoundtrackWindow } = require('../services/movieSoundtracks.service');
const { summarizeMovieSeasons, getMovieEpisodeWindow } = require('../services/movieEpisodes.service');
const { summarizeMovieMedia, getMovieMediaWindow } = require('../services/movieMedia.service');

const getMovies = async (req, res) => {
  const { categoryName, search, view, ids, actorId } = req.query;
  const movies = await movieService.getAll({ categoryName, search, view, ids, actorId });
  sendSuccess(res, {
    count: movies.length,
    data: movies,
  });
};

const getMovieById = async (req, res) => {
  const movie = await movieService.getById(req.params.id);
  const data = await attachDocLikeCounts('movie', movie, req.authUser?._id);
  const detail = req.query?.view === 'detail'
    ? { ...summarizeMovieMedia(data), seasons: summarizeMovieSeasons(data.seasons) }
    : data;
  sendSuccess(res, { data: detail });
};

const getMovieCastCounts = async (req, res) => {
  const data = await movieService.getCastCounts(req.params.id);
  return sendSuccess(res, { data });
};

const getMovieSoundtracks = async (req, res) => {
  const data = await getMovieSoundtrackWindow(req.params.id, req.query);
  return sendSuccess(res, { data });
};

const getMovieEpisodes = async (req, res) => {
  const data = await getMovieEpisodeWindow(req.params.id, req.query);
  return sendSuccess(res, { data });
};

const getMovieMedia = async (req, res) => {
  const data = await getMovieMediaWindow(req.params.id, req.query);
  return sendSuccess(res, { data });
};
const getMoviesByCategory = async (req, res) => {
  const movies = await movieService.getByCategory(req.params.categoryName);
  sendSuccess(res, {
    categoryName: req.params.categoryName,
    count: movies.length,
    data: movies,
  });
};

const getTopRatedMovies = async (req, res) => {
  let filters;
  if (req.query.filters != null) {
    try {
      filters = JSON.parse(req.query.filters);
    } catch {
      throw badRequest('Invalid movie filters');
    }
  }
  const data = await getTopRatedMovieWindow({ ...req.query, filters });
  return sendSuccess(res, { data });
};

const getMoviesWindow = async (req, res) => {
  let filters = {};
  if (req.query.filters != null) {
    try {
      const parsed = JSON.parse(req.query.filters);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        filters = parsed;
      }
    } catch {
      throw badRequest('Invalid movie filters');
    }
  }
  const data = await movieService.getCatalogWindow({
    offset: req.query.offset ?? 0,
    limit: req.query.limit ?? 24,
    filters,
  });
  return sendSuccess(res, { data });
};

module.exports = {
  getMovies,
  getMoviesWindow,
  getMovieById,
  getMovieCastCounts,
  getMovieSoundtracks,
  getMovieEpisodes,
  getMovieMedia,
  getMoviesByCategory,
  getTopRatedMovies,
};
