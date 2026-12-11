const bannerService = require('../services/banner.service');
const { sendSuccess } = require('../utils/response');
const { findMoviesByIdsPreserveOrder } = require('../recommendation/repositories/movieProjection.repository');

const getBanners = async (req, res) => {
  const { lang, movieId } = req.query;
  let items = await bannerService.getAll({ lang, movieId });
  if (req.query.includeMovie === '1') {
    const movies = await findMoviesByIdsPreserveOrder(
      [...new Set(items.map((banner) => banner.movieId).filter(Boolean))],
      { id: 1, title: 1, titleImg: 1, homeImg: 1, category: 1, specs: 1, rating: 1, ratingImdb: 1, ratingKinopoisk: 1, ratingNetflix: 1 }
    );
    const byId = new Map(movies.map((movie) => [String(movie.id), movie]));
    items = items.map((banner) => ({ ...banner, movie: byId.get(String(banner.movieId)) ?? null }));
  }

  sendSuccess(res, {
    count: items.length,
    data: items,
  });
};

const getBannerById = async (req, res) => {
  const item = await bannerService.getById(req.params.id);
  sendSuccess(res, { data: item });
};

const getBannersByLang = async (req, res) => {
  const items = await bannerService.getByLang(req.params.lang);
  sendSuccess(res, {
    lang: req.params.lang,
    count: items.length,
    data: items,
  });
};

module.exports = {
  getBanners,
  getBannerById,
  getBannersByLang,
};
