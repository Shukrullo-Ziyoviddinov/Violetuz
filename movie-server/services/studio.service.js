const StudioModel = require('../models/Studio.model');
const { badRequest, notFound } = require('../utils/errors');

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
}

module.exports = new StudioService();
