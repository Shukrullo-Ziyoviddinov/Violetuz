'use strict';

const Movie = require('../models/Movie.model');
const Music = require('../models/Music.model');
const Clip = require('../models/Clip.model');
const Album = require('../models/Album.model');
const Concert = require('../models/Concert.model');
const Triller = require('../models/Triller.model');
const ShortVideo = require('../models/ShortVideo.model');
const { badRequest } = require('../utils/errors');

const CACHE_TTL_MS = 2 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const cache = new Map();

const uploadedAtMs = (item) => {
  const time = Date.parse(item?.createdAt || item?.uploadedAt || '');
  return Number.isFinite(time) ? time : 0;
};

const sortByUploadedAtDesc = (list) =>
  [...(Array.isArray(list) ? list : [])].sort((a, b) => uploadedAtMs(b) - uploadedAtMs(a));

const extractMovieTrailers = (movies) =>
  sortByUploadedAtDesc(movies).flatMap((movie) => {
    const seen = new Set();
    return (Array.isArray(movie.trailersVideo) ? movie.trailersVideo : []).flatMap((trailer) => {
      const sources =
        typeof trailer?.trailers === 'string'
          ? [trailer.trailers]
          : Object.values(trailer?.trailers || {});
      if (
        trailer?.id == null ||
        !sources.some((source) => typeof source === 'string' && source.trim())
      ) {
        return [];
      }
      const key = `${movie.id}-${trailer.id}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [
        {
          ...trailer,
          trillerimg: trailer.trillerimg || movie.homeImg?.uz || movie.homeImg?.ru || '',
          movieId: movie.id,
          movieTitle: movie.title,
          key,
        },
      ];
    });
  });

const LOADERS = {
  movies: async (channelId) =>
    Movie.find({ channelId })
      .select({ _id: 0 })
      .sort({ createdAt: -1, id: 1 })
      .lean(),
  trailers: async (channelId) => {
    const movies = await Movie.find({ channelId })
      .select({
        _id: 0,
        id: 1,
        title: 1,
        homeImg: 1,
        trailersVideo: 1,
        createdAt: 1,
        uploadedAt: 1,
        channelId: 1,
      })
      .lean();
    return extractMovieTrailers(movies);
  },
  clips: async (channelId) => {
    const rows = await Clip.find({ channelId }).select({ _id: 0 }).lean();
    return sortByUploadedAtDesc(rows);
  },
  music: async (channelId) => {
    const rows = await Music.find({ channelId }).select({ _id: 0 }).lean();
    return sortByUploadedAtDesc(rows);
  },
  albums: async (channelId) => {
    const rows = await Album.find({ channelId }).select({ _id: 0 }).lean();
    return sortByUploadedAtDesc(rows);
  },
  concerts: async (channelId) => {
    const rows = await Concert.find({ channelId }).select({ _id: 0 }).lean();
    return sortByUploadedAtDesc(rows);
  },
  videos: async (channelId) => {
    const rows = await Triller.find({ channelId }).select({ _id: 0 }).lean();
    return sortByUploadedAtDesc(rows);
  },
  shorts: async (channelId) => {
    const rows = await ShortVideo.find({ channelId }).select({ _id: 0 }).lean();
    return sortByUploadedAtDesc(rows);
  },
};

const remember = (key, items) => {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { items, expiresAt: Date.now() + CACHE_TTL_MS });
};

const getChannelContentWindow = async ({ channelId, kind, offset = 0, limit = 12 } = {}) => {
  const safeChannelId = String(channelId || '').trim();
  const safeKind = String(kind || '').trim();
  const loader = LOADERS[safeKind];
  if (!safeChannelId || !loader) {
    throw badRequest('Invalid channel content request');
  }

  const start = Number(offset);
  const take = Number(limit);
  if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(take) || take < 1 || take > 40) {
    throw badRequest('Invalid channel content window');
  }

  const key = `${safeChannelId}:${safeKind}`;
  const cached = cache.get(key);
  let list;
  if (cached && Date.now() < cached.expiresAt) {
    list = cached.items;
  } else {
    list = await loader(safeChannelId);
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

const FILTER_CATALOG_CAP = 300;
const FILTER_MOVIE_PROJECTION = {
  _id: 0,
  id: 1,
  channelId: 1,
  title: 1,
  titleImg: 1,
  homeImg: 1,
  category: 1,
  categoryName: 1,
  rating: 1,
  ratingImdb: 1,
  ratingKinopoisk: 1,
  ratingNetflix: 1,
  ageRestriction: 1,
  specs: 1,
  filterGenre: 1,
  filterCountry: 1,
  movieStudios: 1,
  createdAt: 1,
  uploadedAt: 1,
};
const FILTER_MEDIA_PROJECTION = {
  _id: 0,
  id: 1,
  channelId: 1,
  title: 1,
  img: 1,
  videoImg: 1,
  artist: 1,
  artistId: 1,
  genre: 1,
  country: 1,
  type: 1,
  year: 1,
  duration: 1,
  categoryNameMusic: 1,
  createdAt: 1,
  uploadedAt: 1,
};

const getChannelFilterCatalog = async (channelId) => {
  const safeChannelId = String(channelId || '').trim();
  if (!safeChannelId) {
    throw badRequest('Invalid channel id');
  }

  const key = `filter-catalog:${safeChannelId}`;
  const cached = cache.get(key);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.items;
  }

  const [movies, music, clips, albums, concerts] = await Promise.all([
    Movie.find({ channelId: safeChannelId }, FILTER_MOVIE_PROJECTION)
      .sort({ createdAt: -1, id: 1 })
      .limit(FILTER_CATALOG_CAP)
      .lean(),
    Music.find({ channelId: safeChannelId }, FILTER_MEDIA_PROJECTION)
      .sort({ createdAt: -1, id: 1 })
      .limit(FILTER_CATALOG_CAP)
      .lean(),
    Clip.find({ channelId: safeChannelId }, FILTER_MEDIA_PROJECTION)
      .sort({ createdAt: -1, id: 1 })
      .limit(FILTER_CATALOG_CAP)
      .lean(),
    Album.find({ channelId: safeChannelId }, FILTER_MEDIA_PROJECTION)
      .sort({ createdAt: -1, id: 1 })
      .limit(FILTER_CATALOG_CAP)
      .lean(),
    Concert.find({ channelId: safeChannelId }, FILTER_MEDIA_PROJECTION)
      .sort({ createdAt: -1, id: 1 })
      .limit(FILTER_CATALOG_CAP)
      .lean(),
  ]);

  const result = {
    movie: sortByUploadedAtDesc(movies),
    music: sortByUploadedAtDesc(music),
    klip: sortByUploadedAtDesc(clips),
    album: sortByUploadedAtDesc(albums),
    konsert: sortByUploadedAtDesc(concerts),
  };
  remember(key, result);
  return result;
};

module.exports = {
  SUPPORTED_KINDS: Object.keys(LOADERS),
  getChannelContentWindow,
  getChannelFilterCatalog,
};
