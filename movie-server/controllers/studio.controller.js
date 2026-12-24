const studioService = require('../services/studio.service');
const { sendSuccess } = require('../utils/response');

const getStudios = async (req, res) => {
  const { search } = req.query;
  const items = await studioService.getAll({ search });

  sendSuccess(res, {
    count: items.length,
    data: items,
  });
};

const getStudioById = async (req, res) => {
  const item = await studioService.getById(req.params.id);
  sendSuccess(res, { data: item });
};

const getStudioMovies = async (req, res) => {
  const { offset = 0, limit = 24, ratingType, rating, country, genres, age } = req.query;
  const genreList = typeof genres === 'string' && genres.trim()
    ? genres.split(',').map((g) => g.trim()).filter(Boolean)
    : [];
  const data = await studioService.getMoviesWindow({
    studioId: req.params.id,
    offset,
    limit,
    filters: {
      ratingType,
      rating,
      country,
      genres: genreList,
      age,
    },
  });
  sendSuccess(res, { data });
};

module.exports = {
  getStudios,
  getStudioById,
  getStudioMovies,
};
