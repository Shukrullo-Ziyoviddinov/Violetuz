const MovieModel = require('../models/Movie.model');
const { badRequest, notFound } = require('../utils/errors');

const homeCardFields = {
  id: 1, title: 1, titleImg: 1, homeImg: 1, category: 1, categoryName: 1,
  rating: 1, ratingImdb: 1, ratingKinopoisk: 1, ratingNetflix: 1,
  ageRestriction: 1, specs: 1, filterGenre: 1, filterCountry: 1, movieStudios: 1,
};
const filterFields = {
  id: 1, category: 1, categoryName: 1, typeCategory: 1,
  rating: 1, ratingImdb: 1, ratingKinopoisk: 1, ratingNetflix: 1,
  ageRestriction: 1, filterGenre: 1, filterCountry: 1,
};

const stripMongoId = (doc) => {
  if (!doc) return doc;
  const plain = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  const { _id, ...rest } = plain;
  return rest;
};

class MovieService {
  async getAll(filters = {}) {
    const query = {};

    if (filters.view === 'home' && filters.ids != null) {
      const ids = String(filters.ids).split(',').map(Number);
      if (ids.length > 50 || ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
        throw badRequest('Invalid movie card ids');
      }
      query.id = { $in: ids };
    }

    if (filters.categoryName) {
      query.categoryName = filters.categoryName;
    }

    if (filters.view === 'home' && filters.actorId) {
      const actorId = String(filters.actorId);
      const numeric = Number(actorId);
      query.actors = {
        $in: Number.isSafeInteger(numeric) && numeric > 0 && String(numeric) === actorId
          ? [actorId, numeric]
          : [actorId],
      };
    }

    if (filters.search) {
      const escaped = String(filters.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (escaped) {
        query.$or = [
          { 'title.uz': { $regex: escaped, $options: 'i' } },
          { 'title.ru': { $regex: escaped, $options: 'i' } },
        ];
      }
    }

    const projection = filters.view === 'home' ? homeCardFields :
      filters.view === 'filters' ? filterFields : undefined;
    const movies = await MovieModel.find(query, projection).sort({ id: 1 }).lean();

    return movies.map(stripMongoId);
  }

  async getById(id) {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw badRequest(`Invalid movie id: ${id}`);
    }

    const movie = await MovieModel.findOne({ id: numericId }).lean();

    if (!movie) {
      throw notFound(`Movie not found: ${id}`);
    }

    return stripMongoId(movie);
  }

  async getByCategory(categoryName) {
    const movies = await MovieModel.find({ categoryName }).sort({ id: 1 }).lean();
    return movies.map(stripMongoId);
  }

  async getCastCounts(id) {
    const movie = await MovieModel.findOne({ id: Number(id) }, { actors: 1 }).lean();
    if (!movie) throw notFound(`Movie not found: ${id}`);

    const actorIds = [...new Set((movie.actors || []).map(String))];
    if (!actorIds.length) return [];

    return MovieModel.aggregate([
      {
        $project: {
          matchedActors: {
            $setIntersection: [
              {
                $map: {
                  input: { $ifNull: ['$actors', []] },
                  as: 'actor',
                  in: { $convert: { input: '$$actor', to: 'string', onError: null, onNull: null } },
                },
              },
              { $literal: actorIds },
            ],
          },
        },
      },
      { $unwind: '$matchedActors' },
      { $group: { _id: '$matchedActors', count: { $sum: 1 } } },
      { $project: { _id: 0, actorId: '$_id', count: 1 } },
    ]);
  }

  async create(movieData) {
    const { id: _oldId, ...rest } = movieData || {};
    const movie = new MovieModel(rest);
    await movie.save();
    return stripMongoId(movie);
  }
}

module.exports = new MovieService();
