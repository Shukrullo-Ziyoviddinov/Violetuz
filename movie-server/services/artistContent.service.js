'use strict';

const Music = require('../models/Music.model');
const Album = require('../models/Album.model');
const Clip = require('../models/Clip.model');
const MusicShort = require('../models/MusicShort.model');
const Concert = require('../models/Concert.model');
const Movie = require('../models/Movie.model');
const ArtistMusicStory = require('../models/ArtistMusicStory.model');
const { badRequest } = require('../utils/errors');

const CACHE_TTL_MS = 2 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const cache = new Map();

const LOADERS = {
  music: async (artistId) =>
    Music.find({ artistId }).select({ _id: 0 }).sort({ id: 1 }).lean(),
  albums: async (artistId) =>
    Album.find({ artistId }).select({ _id: 0 }).sort({ id: 1 }).lean(),
  clips: async (artistId) =>
    Clip.find({ artistId }).select({ _id: 0 }).sort({ id: 1 }).lean(),
  shorts: async (artistId) =>
    MusicShort.find({ artistId }).select({ _id: 0 }).sort({ id: 1 }).lean(),
  concerts: async (artistId) =>
    Concert.find({ artistId }).select({ _id: 0 }).sort({ id: 1 }).lean(),
  movies: async (artistId) =>
    Movie.find({ actors: artistId })
      .select({
        _id: 0,
        id: 1,
        title: 1,
        homeImg: 1,
        year: 1,
        country: 1,
        ratingImdb: 1,
        categoryName: 1,
        actors: 1,
      })
      .sort({ id: 1 })
      .lean(),
  stories: async (artistId) =>
    ArtistMusicStory.find({ artistId }).select({ _id: 0 }).sort({ id: 1 }).lean(),
};

const remember = (key, value) => {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
};

const getArtistContentSummary = async (artistId) => {
  const safeId = String(artistId || '').trim();
  if (!safeId) throw badRequest('Invalid artist id');

  const key = `summary:${safeId}`;
  const cached = cache.get(key);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.value;
  }

  const [music, albums, clips, shorts, concerts, movies] = await Promise.all([
    Music.exists({ artistId: safeId }),
    Album.exists({ artistId: safeId }),
    Clip.exists({ artistId: safeId }),
    MusicShort.exists({ artistId: safeId }),
    Concert.exists({ artistId: safeId }),
    Movie.exists({ actors: safeId }),
  ]);

  const summary = {
    hasMusic: Boolean(music),
    hasAlbums: Boolean(albums),
    hasClips: Boolean(clips),
    hasShorts: Boolean(shorts),
    hasConcerts: Boolean(concerts),
    hasMovies: Boolean(movies),
  };
  remember(key, summary);
  return summary;
};

const getArtistContentWindow = async ({ artistId, kind, offset = 0, limit = 24 } = {}) => {
  const safeId = String(artistId || '').trim();
  const safeKind = String(kind || '').trim();
  const loader = LOADERS[safeKind];
  if (!safeId || !loader) {
    throw badRequest('Invalid artist content request');
  }

  const start = Number(offset);
  const take = Number(limit);
  if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(take) || take < 1 || take > 40) {
    throw badRequest('Invalid artist content window');
  }

  const key = `${safeId}:${safeKind}`;
  const cached = cache.get(key);
  let list;
  if (cached && Date.now() < cached.expiresAt) {
    list = cached.value;
  } else {
    list = await loader(safeId);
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
  getArtistContentSummary,
  getArtistContentWindow,
};
