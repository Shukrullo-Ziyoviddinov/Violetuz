const MovieModel = require('../models/Movie.model');
const { badRequest, notFound } = require('../utils/errors');

const homeCardFields = {
  _id: 0,
  id: 1, title: 1, titleImg: 1, homeImg: 1, category: 1, categoryName: 1,
  rating: 1, ratingImdb: 1, ratingKinopoisk: 1, ratingNetflix: 1,
  ageRestriction: 1, specs: 1, filterGenre: 1, filterCountry: 1, movieStudios: 1,
};
const ALLOWED_RATING_TYPES = new Set([
  'rating',
  'ratingImdb',
  'ratingKinopoisk',
  'ratingViolet',
  'ratingNetflix',
]);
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

  async getCatalogWindow({ offset = 0, limit = 24, filters = {} } = {}) {
    const start = Number(offset);
    const take = Number(limit);
    if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(take) || take < 1 || take > 40) {
      throw badRequest('Invalid movies window');
    }

    const query = {};
    if (filters.country != null && String(filters.country).trim() !== '') {
      query.filterCountry = String(filters.country);
    }
    if (Array.isArray(filters.genres) && filters.genres.length > 0) {
      const genres = filters.genres.map((g) => String(g || '').trim()).filter(Boolean);
      if (genres.length > 0) {
        query.filterGenre = { $in: genres };
      }
    }
    if (filters.age != null && filters.age !== '') {
      const ageNum = Number(filters.age);
      query.ageRestriction = Number.isFinite(ageNum)
        ? { $in: [ageNum, String(filters.age)] }
        : filters.age;
    }
    if (filters.category != null && filters.category !== '') {
      const cats = (Array.isArray(filters.category) ? filters.category : [filters.category])
        .map((v) => String(v || '').trim())
        .filter(Boolean);
      if (cats.length > 0) {
        query.category = cats.length === 1 ? cats[0] : { $in: cats };
      }
    }
    if (filters.categoryKey != null && String(filters.categoryKey).trim() !== '') {
      const key = String(filters.categoryKey).trim();
      const keyClause = {
        $or: [
          { category: key },
          { categoryName: key },
          { typeCategory: key },
        ],
      };
      query.$and = [...(query.$and || []), keyClause];
    }
    if (filters.rating != null && filters.rating !== '') {
      const ratingType = ALLOWED_RATING_TYPES.has(filters.ratingType)
        ? filters.ratingType
        : 'rating';
      if (ratingType === 'rating') {
        if (query.category) {
          const prevCategory = query.category;
          delete query.category;
          query.$and = [...(query.$and || []), { category: prevCategory }, { category: { $ne: 'anonslar' } }];
        } else if (query.$and) {
          query.$and = [...query.$and, { category: { $ne: 'anonslar' } }];
        } else {
          query.category = { $ne: 'anonslar' };
        }
      }
      const ratingNum = Number(filters.rating);
      query[ratingType] = Number.isFinite(ratingNum)
        ? { $in: [ratingNum, String(filters.rating)] }
        : String(filters.rating);
    }

    const [items, total] = await Promise.all([
      MovieModel.find(query, homeCardFields)
        .sort({ id: 1 })
        .skip(start)
        .limit(take)
        .lean(),
      MovieModel.countDocuments(query),
    ]);

    const nextOffset = start + items.length;
    return {
      items: items.map(stripMongoId),
      nextOffset,
      hasMore: nextOffset < total,
      total,
    };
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
