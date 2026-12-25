const ShortVideoModel = require('../models/ShortVideo.model');
const { badRequest, notFound } = require('../utils/errors');
const { resolveLocalizedThumbImg } = require('../utils/shortThumbExtractor');
const { scheduleR2Faststart } = require('../utils/mp4Faststart');

const stripMongoId = (doc) => {
  if (!doc) return doc;
  const plain = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  const { _id, ...rest } = plain;
  return rest;
};

class ShortVideoService {
  async getAll(filters = {}) {
    const query = {};
    if (filters.ids != null) {
      const ids = String(filters.ids).split(',').map(Number);
      if (ids.length > 50 || ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
        throw badRequest('Invalid shorts ids');
      }
      query.id = { $in: ids };
    }

    if (filters.movieId != null) {
      query.movieId = Number(filters.movieId);
    }

    if (filters.type) {
      query.type = String(filters.type).trim();
    }

    const fields = filters.homeCards ? { id: 1, movieId: 1, type: 1, video: 1, thumbImg: 1 } : undefined;
    const items = await ShortVideoModel.find(query, fields).sort({ id: 1 }).lean();
    return items.map(stripMongoId);
  }

  async getById(id) {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw badRequest(`Invalid short id: ${id}`);
    }

    const item = await ShortVideoModel.findOne({ id: numericId }).lean();
    if (!item) {
      throw notFound(`Short not found: ${id}`);
    }

    return stripMongoId(item);
  }

  async getByMovieId(movieId) {
    const numericId = Number(movieId);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw badRequest(`Invalid movie id: ${movieId}`);
    }

    const items = await ShortVideoModel.find({ movieId: numericId }).sort({ id: 1 }).lean();
    return items.map(stripMongoId);
  }

  async create(data) {
    const { id: _oldId, ...rest } = data || {};
    if (rest.type) {
      rest.type = String(rest.type).trim();
    }

    if (rest.video && (!rest.thumbImg?.uz || !rest.thumbImg?.ru)) {
      rest.thumbImg = await resolveLocalizedThumbImg(rest.video, rest.thumbImg);
    }

    const item = new ShortVideoModel(rest);
    await item.save();
    scheduleR2Faststart(rest.video);
    return stripMongoId(item);
  }
}

module.exports = new ShortVideoService();
