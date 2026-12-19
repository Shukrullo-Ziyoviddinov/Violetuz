const crypto = require('crypto');
const Movie = require('../models/Movie.model');
const { badRequest, notFound, createHttpError } = require('../utils/errors');

function mediaItemsOf(movie, kind) {
  const source = Array.isArray(movie?.[kind]) ? movie[kind] : [];
  const items = [];
  for (const entry of source) {
    const src = typeof entry === 'string' ? entry : entry?.src;
    if (typeof src !== 'string' || !src.trim()) continue;
    const item = { index: items.length, src };
    if (kind === 'clips') item.title = typeof entry === 'object' ? entry.title || '' : '';
    items.push(item);
  }
  return items;
}

function summarizeMovieMedia(movie) {
  const { scenes, clips, ...detail } = movie;
  return {
    ...detail,
    mediaCounts: {
      scenes: mediaItemsOf({ scenes }, 'scenes').length,
      clips: mediaItemsOf({ clips }, 'clips').length,
    },
  };
}

async function getMovieMediaWindow(movieId, { kind, offset, limit, version, view }) {
  if (kind !== 'scenes' && kind !== 'clips') throw badRequest('Invalid movie media kind');
  const gallery = view === 'gallery';
  const start = gallery ? 0 : Number(offset);
  const size = Number(limit);
  if (!gallery && (!Number.isSafeInteger(start) || start < 0 ||
      !Number.isSafeInteger(size) || size < 1 || size > 50)) {
    throw badRequest('Invalid movie media window');
  }
  const movie = await Movie.findOne({ id: Number(movieId) }, { _id: 0, [kind]: 1 }).lean();
  if (!movie) throw notFound(`Movie not found: ${movieId}`);
  const ranked = mediaItemsOf(movie, kind);
  const currentVersion = crypto.createHash('sha256').update(JSON.stringify(ranked)).digest('hex');
  if (version && version !== currentVersion) throw createHttpError(409, 'Movie media changed');
  const items = gallery ? ranked : ranked.slice(start, start + size);
  const nextOffset = start + items.length;
  return { items, total: ranked.length, nextOffset, hasMore: nextOffset < ranked.length, version: currentVersion };
}

module.exports = { summarizeMovieMedia, getMovieMediaWindow };
