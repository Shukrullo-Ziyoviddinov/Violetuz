'use strict';

const Actor = require('../models/Actor.model');
const Movie = require('../models/Movie.model');
const { badRequest, notFound } = require('../utils/errors');

const CACHE_TTL_MS = 2 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const cache = new Map();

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
  actors: 1,
};

const remember = (key, value) => {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
};

const parseActorId = (actorId) => {
  const num = Number(actorId);
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw badRequest('Invalid actor id');
  }
  return num;
};

const actorIdVariants = (numId) => [numId, String(numId)];

const countMoviesByActorIds = async (actorIds = []) => {
  const normalized = actorIds.map((id) => Number(id)).filter((id) => Number.isSafeInteger(id) && id > 0);
  if (normalized.length === 0) return new Map();
  const variants = normalized.flatMap(actorIdVariants);
  const rows = await Movie.aggregate([
    { $match: { actors: { $in: variants } } },
    { $unwind: '$actors' },
    { $match: { actors: { $in: variants } } },
    { $group: { _id: { $toString: '$actors' }, count: { $sum: 1 } } },
  ]);
  const counts = new Map();
  for (const row of rows) {
    counts.set(String(row._id), row.count);
  }
  return counts;
};

const loadSimilarActors = async (numId) => {
  const actor = await Actor.findOne({ id: numId }).select({ _id: 0, id: 1, actorsGenre: 1 }).lean();
  if (!actor) throw notFound('Actor not found');
  const genre = String(actor.actorsGenre || '').trim();
  if (!genre) return [];
  const escaped = genre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const list = await Actor.find({
    id: { $ne: numId },
    actorsGenre: { $regex: new RegExp(`^${escaped}$`, 'i') },
  })
    .select({ _id: 0, id: 1, name: 1, image: 1, actorsGenre: 1, subscribers: 1 })
    .sort({ id: 1 })
    .limit(12)
    .lean();
  const counts = await countMoviesByActorIds(list.map((a) => a.id));
  return list.map((a) => ({
    ...a,
    movieCount: counts.get(String(a.id)) || 0,
  }));
};

const LOADERS = {
  similar: loadSimilarActors,
  topRated: async (numId) =>
    Movie.find({
      actors: { $in: actorIdVariants(numId) },
      ratingImdb: { $gt: 0 },
    })
      .select({ _id: 0, id: 1, title: 1, homeImg: 1, ratingImdb: 1 })
      .sort({ ratingImdb: -1, id: 1 })
      .limit(40)
      .lean(),
  movies: async (numId) =>
    Movie.find({ actors: { $in: actorIdVariants(numId) } })
      .select(MOVIE_LIST_PROJECTION)
      .sort({ id: 1 })
      .lean(),
};

const getActorContentSummary = async (actorId) => {
  const numId = parseActorId(actorId);
  const key = `summary:${numId}`;
  const cached = cache.get(key);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.value;
  }

  const actor = await Actor.findOne({ id: numId }).select({ _id: 0, id: 1, actorsGenre: 1 }).lean();
  if (!actor) throw notFound('Actor not found');

  const variants = actorIdVariants(numId);
  const genre = String(actor.actorsGenre || '').trim();
  const similarPromise = genre
    ? Actor.exists({
        id: { $ne: numId },
        actorsGenre: { $regex: new RegExp(`^${genre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
      })
    : Promise.resolve(null);

  const [similarExists, topRatedExists, totalMovies] = await Promise.all([
    similarPromise,
    Movie.exists({ actors: { $in: variants }, ratingImdb: { $gt: 0 } }),
    Movie.countDocuments({ actors: { $in: variants } }),
  ]);

  const summary = {
    hasSimilarActors: Boolean(similarExists),
    hasTopRatedMovies: Boolean(topRatedExists),
    hasMovies: totalMovies > 0,
    totalMovies,
  };
  remember(key, summary);
  return summary;
};

const getActorContentWindow = async ({ actorId, kind, offset = 0, limit = 24 } = {}) => {
  const numId = parseActorId(actorId);
  const safeKind = String(kind || '').trim();
  const loader = LOADERS[safeKind];
  if (!loader) {
    throw badRequest('Invalid actor content request');
  }

  const start = Number(offset);
  const take = Number(limit);
  if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(take) || take < 1 || take > 40) {
    throw badRequest('Invalid actor content window');
  }

  const key = `${numId}:${safeKind}`;
  const cached = cache.get(key);
  let list;
  if (cached && Date.now() < cached.expiresAt) {
    list = cached.value;
  } else {
    list = await loader(numId);
    remember(key, list);
  }

  const items = list.slice(start, start + take);
  const nextOffset = start + items.length;
  return {
    items,
    nextOffset,
    hasMore: nextOffset < list.length,
    total: list.length,
  };
};

module.exports = {
  SUPPORTED_KINDS: Object.keys(LOADERS),
  getActorContentSummary,
  getActorContentWindow,
};
