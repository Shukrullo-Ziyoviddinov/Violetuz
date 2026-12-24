const ActorModel = require('../models/Actor.model');
const { badRequest, notFound } = require('../utils/errors');
const r2Service = require('./r2Service');
const { extractAndUploadThumb } = require('../utils/shortThumbExtractor');

const warmingActorThumbs = new Set();

const warmActorVideoDraphyThumbs = (actor) => {
  if (!actor || !r2Service.isR2Configured()) return;
  const list = Array.isArray(actor.videoDraphy) ? actor.videoDraphy : [];
  const needsWarm = list.some((item) => item?.src && !item?.thumbImg);
  if (!needsWarm) return;

  const key = String(actor.id);
  if (warmingActorThumbs.has(key)) return;
  warmingActorThumbs.add(key);

  setImmediate(async () => {
    try {
      const updated = [...list];
      let changed = false;
      for (let i = 0; i < updated.length; i += 1) {
        const item = updated[i];
        if (!item?.src || item.thumbImg) continue;
        try {
          const thumbImg = await extractAndUploadThumb(item.src);
          if (thumbImg) {
            updated[i] = { ...item, thumbImg };
            changed = true;
          }
        } catch {
          /* ignore single item failure so others can proceed */
        }
      }
      if (changed) {
        await ActorModel.updateOne({ id: actor.id }, { $set: { videoDraphy: updated } });
      }
    } catch {
      /* noop */
    } finally {
      warmingActorThumbs.delete(key);
    }
  });
};

const stripMongoId = (doc) => {
  if (!doc) return doc;
  const plain = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  const { _id, ...rest } = plain;
  return rest;
};

class ActorService {
  async getAll(filters = {}) {
    const query = {};

    if (filters.actorsGenre) {
      query.actorsGenre = filters.actorsGenre;
    }

    if (filters.ids && Array.isArray(filters.ids) && filters.ids.length > 0) {
      query.id = { $in: filters.ids };
    }

    if (filters.search) {
      const escaped = String(filters.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (escaped) {
        query.$or = [
          { 'name.uz': { $regex: escaped, $options: 'i' } },
          { 'name.ru': { $regex: escaped, $options: 'i' } },
        ];
      }
    }

    const actors = await ActorModel.find(query).sort({ id: 1 }).lean();
    return actors.map(stripMongoId);
  }

  async getById(id) {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw badRequest(`Invalid actor id: ${id}`);
    }

    const actor = await ActorModel.findOne({ id: numericId }).lean();
    if (!actor) {
      throw notFound(`Actor not found: ${id}`);
    }

    const stripped = stripMongoId(actor);
    warmActorVideoDraphyThumbs(stripped);
    return stripped;
  }

  async getByIds(ids = []) {
    const idList = Array.isArray(ids) ? ids : [];
    const numericIds = idList
      .map((value) => Number(value))
      .filter((value) => Number.isInteger(value) && value > 0);

    if (numericIds.length === 0) {
      return [];
    }

    const actors = await ActorModel.find({ id: { $in: numericIds } }).sort({ id: 1 }).lean();
    return actors.map(stripMongoId);
  }

  async getByGenre(actorsGenre) {
    const actors = await ActorModel.find({ actorsGenre }).sort({ id: 1 }).lean();
    return actors.map(stripMongoId);
  }

  async create(actorData) {
    const { id: _oldId, ...rest } = actorData || {};
    if (rest.actorsGenre) {
      rest.actorsGenre = String(rest.actorsGenre).trim();
    }

    const actor = new ActorModel(rest);
    await actor.save();
    const stripped = stripMongoId(actor);
    warmActorVideoDraphyThumbs(stripped);
    return stripped;
  }
}

module.exports = new ActorService();
