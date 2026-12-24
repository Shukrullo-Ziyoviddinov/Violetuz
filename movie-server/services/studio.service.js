const StudioModel = require('../models/Studio.model');
const MovieModel = require('../models/Movie.model');
const { badRequest, notFound } = require('../utils/errors');

const ALLOWED_RATING_TYPES = new Set([
  'rating',
  'ratingImdb',
  'ratingKinopoisk',
  'ratingViolet',
  'ratingNetflix',
]);

const MOVIE_LIST_PROJECTION = {
  _id: 0,
  id: 1,
  title: 1,
  homeImg: 1,
  year: 1,
  country: 1,
  filterCountry: 1,
  filterGenre: 1,
  ageRestriction: 1,
  rating: 1,
  ratingImdb: 1,
  ratingKinopoisk: 1,
  ratingViolet: 1,
  ratingNetflix: 1,
  category: 1,
  categoryName: 1,
  specs: 1,
  movieStudios: 1,
};

const stripMongoId = (doc) => {
  if (!doc) return doc;
  const plain = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  const { _id, ...rest } = plain;
  return rest;
};

class StudioService {
  async getAll(filters = {}) {
    const query = {};

    if (filters.search) {
      const escaped = String(filters.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (escaped) {
        query.$or = [
          { id: { $regex: escaped, $options: 'i' } },
          { 'title.uz': { $regex: escaped, $options: 'i' } },
          { 'title.ru': { $regex: escaped, $options: 'i' } },
        ];
      }
    }

    const items = await StudioModel.find(query).sort({ sortOrder: 1, id: 1 }).lean();
    return items.map(stripMongoId);
  }

  async getById(id) {
    const studioId = String(id || '').trim();
    if (!studioId) {
      throw badRequest(`Invalid studio id: ${id}`);
    }

    const item = await StudioModel.findOne({ id: studioId }).lean();
    if (!item) {
      throw notFound(`Studio not found: ${id}`);
    }

    return stripMongoId(item);
  }

  async getMoviesWindow({ studioId, offset = 0, limit = 24, filters = {} } = {}) {
    const safeId = String(studioId || '').trim();
    if (!safeId) throw badRequest('Invalid studio id');

    const start = Number(offset);
    const take = Number(limit);
    if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(take) || take < 1 || take > 40) {
      throw badRequest('Invalid studio movies window');
    }

    const studio = await StudioModel.findOne({ id: safeId }).select({ _id: 0, id: 1, filterStudio: 1 }).lean();
    if (!studio) throw notFound(`Studio not found: ${safeId}`);

    const rawKeys = studio.filterStudio ?? studio.id;
    const keys = (Array.isArray(rawKeys) ? rawKeys : [rawKeys])
      .map((v) => String(v || '').trim())
      .filter(Boolean);

    const query = { movieStudios: { $in: keys } };

    if (filters.country) {
      query.filterCountry = String(filters.country);
    }
    if (Array.isArray(filters.genres) && filters.genres.length > 0) {
      query.filterGenre = { $in: filters.genres.map(String) };
    }
    if (filters.age != null && filters.age !== '') {
      const ageNum = Number(filters.age);
      query.ageRestriction = Number.isFinite(ageNum) ? ageNum : filters.age;
    }
    if (filters.rating != null && filters.rating !== '') {
      const ratingType = ALLOWED_RATING_TYPES.has(filters.ratingType)
        ? filters.ratingType
        : 'rating';
      if (ratingType === 'rating') {
        query.category = { $ne: 'anonslar' };
      }
      const ratingNum = Number(filters.rating);
      query[ratingType] = Number.isFinite(ratingNum)
        ? { $in: [ratingNum, String(filters.rating)] }
        : String(filters.rating);
    }

    const [items, total] = await Promise.all([
      MovieModel.find(query)
        .select(MOVIE_LIST_PROJECTION)
        .sort({ id: 1 })
        .skip(start)
        .limit(take)
        .lean(),
      MovieModel.countDocuments(query),
    ]);

    const nextOffset = start + items.length;
    return {
      items,
      nextOffset,
      hasMore: nextOffset < total,
      total,
    };
  }
}

module.exports = new StudioService();
