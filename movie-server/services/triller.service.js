const TrillerModel = require('../models/Triller.model');
const { badRequest, notFound } = require('../utils/errors');
const { scheduleR2Faststart } = require('../utils/mp4Faststart');

const stripMongoId = (doc) => {
  if (!doc) return doc;
  const plain = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  const { _id, ...rest } = plain;
  return rest;
};

const normalizeLocalized = (value, fieldName) => {
  if (value == null) {
    throw badRequest(`${fieldName} is required`);
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      throw badRequest(`${fieldName} must be a non-empty string`);
    }
    return { uz: trimmed, ru: trimmed };
  }

  if (typeof value !== 'object') {
    throw badRequest(`${fieldName} must be a string or { uz, ru } object`);
  }

  const uz = value.uz != null ? String(value.uz).trim() : '';
  const ru = value.ru != null ? String(value.ru).trim() : '';

  if (!uz && !ru) {
    throw badRequest(`${fieldName} must include uz or ru`);
  }

  return { uz, ru };
};

const normalizeCount = (value, fieldName, fallback = 0) => {
  if (value == null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || !Number.isInteger(num)) {
    throw badRequest(`${fieldName} must be a non-negative integer`);
  }
  return num;
};

const normalizeRating = (value, fieldName, fallback = 0) => {
  if (value == null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw badRequest(`${fieldName} must be a non-negative number`);
  }
  return Math.round(num * 10) / 10;
};

const normalizeDescriptionLang = (value) => {
  if (!value || typeof value !== 'object') {
    return { text: '', year: '', country: '', genre: '' };
  }
  return {
    text: value.text != null ? String(value.text).trim() : '',
    year: value.year != null ? String(value.year).trim() : '',
    country: value.country != null ? String(value.country).trim() : '',
    genre: value.genre != null ? String(value.genre).trim() : '',
  };
};

const normalizeStringList = (value) => {
  if (value == null || value === '') return [];
  const source = Array.isArray(value) ? value : [value];
  const seen = new Set();
  const list = [];
  for (const item of source) {
    const token = item != null ? String(item).trim() : '';
    if (!token || seen.has(token)) continue;
    seen.add(token);
    list.push(token);
  }
  return list;
};

const normalizeActorIds = (value) => {
  if (value == null || value === '') return [];
  const source = Array.isArray(value) ? value : [value];
  const seen = new Set();
  const list = [];
  for (const item of source) {
    if (typeof item === 'number' && Number.isInteger(item) && item > 0) {
      const key = `n:${item}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(item);
      continue;
    }
    const token = item != null ? String(item).trim() : '';
    if (!token || seen.has(token)) continue;
    const asNumber = Number(token);
    if (Number.isInteger(asNumber) && String(asNumber) === token && asNumber > 0) {
      const key = `n:${asNumber}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(asNumber);
      continue;
    }
    seen.add(token);
    list.push(token);
  }
  return list;
};

const normalizeOptionalPositiveInt = (value) => {
  if (value == null || value === '') return null;
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
};

const normalizeOptionalDuration = (value) => {
  if (value == null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw badRequest('duration must be a non-negative number');
  }
  return Math.round(num);
};

const normalizeDescription = (value) => {
  if (!value || typeof value !== 'object') {
    return {
      uz: normalizeDescriptionLang(null),
      ru: normalizeDescriptionLang(null),
    };
  }
  return {
    uz: normalizeDescriptionLang(value.uz),
    ru: normalizeDescriptionLang(value.ru),
  };
};

const TRILLER_LIST_TTL_MS = 30_000;
const parseCatalogCap = () => {
  const raw = Number(process.env.TRILLER_CATALOG_CAP);
  if (Number.isInteger(raw) && raw >= 50 && raw <= 5000) return raw;
  return 500;
};
const TRILLER_POOL_CAP = parseCatalogCap();
const TRILLER_TARGETED_CAP = 80;
const TRILLER_LIST_PROJECTION = {
  _id: 0,
  id: 1,
  channelId: 1,
  title: 1,
  video: 1,
  videoImg: 1,
  trillerGenre: 1,
  filterGenre: 1,
  filterCountry: 1,
  actors: 1,
  franchiseMovieId: 1,
  franchiseOrder: 1,
  ageLimit: 1,
  like: 1,
  dislike: 1,
  reytingImdb: 1,
  reytingKinopoisk: 1,
  duration: 1,
  createdAt: 1,
};

let trillerListCache = null;
let trillerListInflight = null;

const normalizeIdList = (values = [], max = 50) => {
  const seen = new Set();
  const out = [];
  for (const v of Array.isArray(values) ? values : []) {
    const n = Number(v);
    if (!Number.isSafeInteger(n) || n <= 0 || seen.has(n)) continue;
    seen.add(n);
    out.push(n);
    if (out.length >= max) break;
  }
  return out;
};

const normalizeActorVariants = (values = [], max = 25) => {
  const seen = new Set();
  const out = [];
  for (const v of Array.isArray(values) ? values : []) {
    const str = String(v ?? '').trim();
    if (!str || seen.has(str)) continue;
    seen.add(str);
    out.push(str);
    const num = Number(str);
    if (Number.isSafeInteger(num) && num > 0 && String(num) === str) {
      out.push(num);
    }
    if (seen.size >= max) break;
  }
  return out;
};

class TrillerService {
  invalidateCache() {
    trillerListCache = null;
  }

  async getBasePool(limit = TRILLER_POOL_CAP) {
    const cap = Math.max(1, Math.min(5000, Number(limit) || TRILLER_POOL_CAP));
    const now = Date.now();
    if (trillerListCache && trillerListCache.cap === cap && now < trillerListCache.expiresAt) {
      return trillerListCache.items;
    }
    if (trillerListInflight && trillerListInflight.cap === cap) {
      return trillerListInflight.promise;
    }
    const promise = TrillerModel.find({}, TRILLER_LIST_PROJECTION)
      .sort({ createdAt: -1, id: -1 })
      .limit(cap)
      .lean()
      .then((items) => {
        const clean = items.map(stripMongoId);
        trillerListCache = {
          cap,
          items: clean,
          expiresAt: Date.now() + TRILLER_LIST_TTL_MS,
        };
        return clean;
      })
      .finally(() => {
        if (trillerListInflight && trillerListInflight.promise === promise) {
          trillerListInflight = null;
        }
      });
    trillerListInflight = { cap, promise };
    return promise;
  }

  async getAll() {
    return this.getBasePool(TRILLER_POOL_CAP);
  }

  /**
   * 10k+-safe candidate pool for recommendation-triller.
   * Reads a bounded indexed base pool (newest TRILLER_POOL_CAP trillers).
   * Only when the collection exceeds the cap does it run tiny targeted indexed
   * queries for the viewer's recent movies and favorite actors so franchise seats
   * and actor rotation never miss older trillers.
   */
  async getCandidatePool({ franchiseMovieIds = [], actorIds = [], limit = TRILLER_POOL_CAP } = {}) {
    const cap = Math.max(1, Math.min(5000, Number(limit) || TRILLER_POOL_CAP));
    const base = await this.getBasePool(cap);
    if (base.length < cap) {
      return base;
    }

    const movieIds = normalizeIdList(franchiseMovieIds, 20);
    const actorVariants = normalizeActorVariants(actorIds, 20);
    if (!movieIds.length && !actorVariants.length) {
      return base;
    }

    const seen = new Set(base.map((item) => String(item.id)));
    const orClauses = [];
    if (movieIds.length) {
      orClauses.push({ franchiseMovieId: { $in: movieIds } });
    }
    if (actorVariants.length) {
      orClauses.push({ actors: { $in: actorVariants } });
    }

    const extra = await TrillerModel.find({ $or: orClauses }, TRILLER_LIST_PROJECTION)
      .sort({ createdAt: -1, id: -1 })
      .limit(TRILLER_TARGETED_CAP)
      .lean();

    if (!extra.length) return base;

    const merged = [...base];
    for (const doc of extra) {
      const clean = stripMongoId(doc);
      const key = String(clean.id);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(clean);
    }
    return merged;
  }

  async getByIds(ids = []) {
    const cleanIds = normalizeIdList(ids, 50);
    if (!cleanIds.length) return [];
    const items = await TrillerModel.find({ id: { $in: cleanIds } }, TRILLER_LIST_PROJECTION)
      .sort({ id: 1 })
      .lean();
    return items.map(stripMongoId);
  }

  async getById(id) {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw badRequest(`Invalid triller id: ${id}`);
    }

    const item = await TrillerModel.findOne({ id: numericId }).lean();
    if (!item) {
      throw notFound(`Triller not found: ${id}`);
    }

    return stripMongoId(item);
  }

  async create(data) {
    const { id: _oldId, ...raw } = data || {};

    const payload = {
      channelId: raw.channelId != null ? String(raw.channelId).trim() : '',
      title: normalizeLocalized(raw.title, 'title'),
      video: normalizeLocalized(raw.video, 'video'),
      videoImg: normalizeLocalized(raw.videoImg, 'videoImg'),
      trillerGenre: normalizeLocalized(raw.trillerGenre, 'trillerGenre'),
      filterGenre: normalizeStringList(raw.filterGenre),
      filterCountry: normalizeStringList(raw.filterCountry),
      actors: normalizeActorIds(raw.actors),
      franchiseMovieId: normalizeOptionalPositiveInt(raw.franchiseMovieId),
      franchiseOrder: normalizeOptionalPositiveInt(raw.franchiseOrder),
      ageLimit: normalizeCount(raw.ageLimit, 'ageLimit', 0),
      like: normalizeCount(raw.like, 'like', 0),
      dislike: normalizeCount(raw.dislike, 'dislike', 0),
      reytingImdb: normalizeRating(raw.reytingImdb, 'reytingImdb', 0),
      reytingKinopoisk: normalizeRating(raw.reytingKinopoisk, 'reytingKinopoisk', 0),
      duration: normalizeOptionalDuration(raw.duration),
      description: normalizeDescription(raw.description),
    };

    const item = new TrillerModel(payload);
    await item.save();
    this.invalidateCache();
    scheduleR2Faststart(payload.video);
    return stripMongoId(item);
  }
}

module.exports = new TrillerService();
