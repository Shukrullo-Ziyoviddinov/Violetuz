const ContentView = require('../models/ContentView.model');
const { VIEW_TYPES } = ContentView;
const Movie = require('../models/Movie.model');
const Music = require('../models/Music.model');
const Clip = require('../models/Clip.model');
const Concert = require('../models/Concert.model');
const Triller = require('../models/Triller.model');
const ShortVideo = require('../models/ShortVideo.model');
const MusicShort = require('../models/MusicShort.model');
const Album = require('../models/Album.model');
const Post = require('../posts/Post.model');
const { badRequest, notFound } = require('../utils/errors');

const TYPE_ALIASES = Object.freeze({
  movie: 'movie',
  music: 'music',
  klip: 'klip',
  clip: 'klip',
  konsert: 'konsert',
  concert: 'konsert',
  triller: 'triller',
  trailer: 'trailer',
  album: 'album',
  movietrailer: 'trailer',
  movieshorts: 'movieShorts',
  movieshort: 'movieShorts',
  musicshorts: 'musicshorts',
  musicshort: 'musicshorts',
  post: 'post',
});

const normalizeType = (raw) => {
  const compact = String(raw || '')
    .trim()
    .replace(/_/g, '')
    .toLowerCase();
  return TYPE_ALIASES[compact] || null;
};

const assertType = (raw) => {
  const type = normalizeType(raw);
  if (!type || !VIEW_TYPES.includes(type)) {
    throw badRequest(`type noto‘g‘ri: ${raw}`, {
      allowedTypes: [...VIEW_TYPES],
    });
  }
  return type;
};

const normalizeItemId = (id) => {
  if (id == null || id === '') throw badRequest('id majburiy');
  return String(id).trim();
};

/** itemId: "movieId-trailerId" (LikeButton getTrailerKey bilan bir xil) */
const parseTrailerItemId = (idStr) => {
  const parts = String(idStr).split('-');
  if (parts.length < 2) return null;
  const movieId = Number(parts[0]);
  const trailerId = Number(parts[parts.length - 1]);
  if (!Number.isInteger(movieId) || !Number.isInteger(trailerId)) return null;
  if (String(movieId) !== parts[0]) return null;
  if (String(trailerId) !== parts[parts.length - 1]) return null;
  return { movieId, trailerId };
};

const assertItemExists = async (type, itemId) => {
  const idStr = normalizeItemId(itemId);
  const numericId = Number(idStr);
  const useNumeric = Number.isInteger(numericId) && String(numericId) === idStr;

  let doc = null;
  switch (type) {
    case 'movie':
      doc = useNumeric
        ? await Movie.findOne({ id: numericId }).select({ id: 1 }).lean()
        : null;
      break;
    case 'music':
      doc = useNumeric
        ? await Music.findOne({ id: numericId }).select({ id: 1 }).lean()
        : null;
      break;
    case 'album':
      doc = useNumeric
        ? await Album.findOne({ id: numericId }).select({ id: 1 }).lean()
        : null;
      break;
    case 'klip':
      doc = useNumeric
        ? await Clip.findOne({ id: numericId }).select({ id: 1 }).lean()
        : null;
      break;
    case 'konsert':
      doc = useNumeric
        ? await Concert.findOne({ id: numericId }).select({ id: 1 }).lean()
        : null;
      break;
    case 'triller':
      doc = useNumeric
        ? await Triller.findOne({ id: numericId }).select({ id: 1 }).lean()
        : null;
      break;
    case 'movieShorts':
      doc = useNumeric
        ? await ShortVideo.findOne({ id: numericId }).select({ id: 1 }).lean()
        : null;
      break;
    case 'musicshorts':
      doc = useNumeric
        ? await MusicShort.findOne({ id: numericId }).select({ id: 1 }).lean()
        : null;
      break;
    case 'post':
      doc = useNumeric
        ? await Post.findOne({ id: numericId }).select({ id: 1 }).lean()
        : null;
      break;
    case 'trailer': {
      const parsed = parseTrailerItemId(idStr);
      if (parsed) {
        const movie = await Movie.findOne({ id: parsed.movieId })
          .select({ id: 1, trailersVideo: 1 })
          .lean();
        const list = Array.isArray(movie?.trailersVideo) ? movie.trailersVideo : [];
        const trailer =
          list.find((t) => Number(t?.id) === parsed.trailerId) ||
          list.find((t) => String(t?.id) === String(parsed.trailerId)) ||
          null;
        if (movie && trailer) doc = { id: movie.id };
      }
      break;
    }
    default:
      break;
  }

  if (!doc) throw notFound(`${type} topilmadi: ${idStr}`);
};

const MAX_BATCH_VIEW_ITEMS = 100;

const getViewCount = async ({ id, type }) => {
  const safeType = assertType(type);
  const itemId = normalizeItemId(id);
  const viewCount = await ContentView.countDocuments({ type: safeType, itemId });
  return { viewCount, type: safeType, id: itemId };
};

/**
 * Bir necha kartochkaning ko‘rishlar sonini bitta MongoDB aggregate so‘rovda qaytaradi.
 * Natija: { counts: { "<safeType>:<itemId>": number } }
 */
const getViewCountsBatch = async (rawItems = []) => {
  if (!Array.isArray(rawItems)) {
    throw badRequest('items array majburiy');
  }
  const sliced = rawItems.slice(0, MAX_BATCH_VIEW_ITEMS);
  const byType = new Map();
  const normalizedPairs = [];

  for (const entry of sliced) {
    if (!entry || typeof entry !== 'object') continue;
    const safeType = normalizeType(entry.type);
    if (!safeType || !VIEW_TYPES.includes(safeType)) continue;
    if (entry.id == null || entry.id === '') continue;
    const itemId = String(entry.id).trim();
    if (!itemId) continue;
    if (!byType.has(safeType)) byType.set(safeType, new Set());
    byType.get(safeType).add(itemId);
    normalizedPairs.push([safeType, itemId]);
  }

  const counts = {};
  for (const [safeType, itemId] of normalizedPairs) {
    counts[`${safeType}:${itemId}`] = 0;
  }

  if (!byType.size) {
    return { counts };
  }

  const orClauses = [...byType.entries()].map(([safeType, idsSet]) => ({
    type: safeType,
    itemId: { $in: [...idsSet] },
  }));

  const rows = await ContentView.aggregate([
    { $match: orClauses.length === 1 ? orClauses[0] : { $or: orClauses } },
    {
      $group: {
        _id: { type: '$type', itemId: '$itemId' },
        count: { $sum: 1 },
      },
    },
  ]);

  for (const row of rows) {
    const t = row?._id?.type;
    const id = row?._id?.itemId;
    if (t && id != null) {
      counts[`${t}:${id}`] = Number(row.count) || 0;
    }
  }

  return { counts };
};

/**
 * Bitta user + type + id uchun bir marta yoziladi.
 * Qayta kirishda unique index tufayli +1 bo‘lmaydi.
 * Movie recommendation/affinity bu endpoint orqali emas — /recommendations/progress.
 */
const recordView = async (userId, { id, type } = {}) => {
  const safeType = assertType(type);
  const itemId = normalizeItemId(id);

  await assertItemExists(safeType, itemId);

  let recorded = false;
  try {
    await ContentView.create({
      userId,
      type: safeType,
      itemId,
    });
    recorded = true;
  } catch (err) {
    if (err?.code !== 11000) throw err;
  }

  const viewCount = await ContentView.countDocuments({ type: safeType, itemId });

  // Movie "ko'rildi" + affinity faqat POST /recommendations/progress (≥5 daqiqa) orqali.
  // Bu yerda recommendation hook yo'q — threshold'siz affinity footgun oldini olish.

  return {
    viewCount,
    recorded,
    type: safeType,
    id: itemId,
  };
};

module.exports = {
  recordView,
  getViewCount,
  getViewCountsBatch,
  assertType,
  VIEW_TYPES,
};
