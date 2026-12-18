const crypto = require('crypto');
const Movie = require('../models/Movie.model');
const Music = require('../models/Music.model');
const Clip = require('../models/Clip.model');
const Concert = require('../models/Concert.model');
const Artist = require('../models/Artist.model');
const { badRequest, notFound, createHttpError } = require('../utils/errors');

const CARD_FIELDS = { _id: 0, id: 1, title: 1, img: 1, artistId: 1, type: 1 };

const artistIdsOf = (value) => (Array.isArray(value) ? value : [value])
  .map((id) => String(id || '').trim()).filter(Boolean);

const readCards = (model, ids, video = false) => model.find({
  id: { $in: ids },
  title: { $type: 'string' },
  categoryNameMusic: { $type: 'string' },
  ...(video ? { video: { $type: 'string' } } : {}),
}, CARD_FIELDS).lean();

async function getMovieSoundtrackWindow(movieId, { kind, offset, limit, version }) {
  if (kind !== 'music' && kind !== 'video') throw badRequest('Invalid soundtrack kind');
  const start = Number(offset);
  const size = Number(limit);
  if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(size) || size < 1 || size > 50) {
    throw badRequest('Invalid soundtrack window');
  }
  const field = kind === 'music' ? 'movieSauntrik' : 'movieSauntrikVideo';
  const movie = await Movie.findOne({ id: Number(movieId) }, { _id: 0, [field]: 1 }).lean();
  if (!movie) throw notFound(`Movie not found: ${movieId}`);

  const source = Array.isArray(movie[field]) ? movie[field] : [];
  const ids = [...new Set(source.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))];
  const currentVersion = crypto.createHash('sha256').update(JSON.stringify(ids)).digest('hex');
  if (version && version !== currentVersion) throw createHttpError(409, 'Movie soundtracks changed');
  const window = ids.slice(start, start + size);
  const nextOffset = start + window.length;
  let items = [];
  if (window.length) {
    if (kind === 'music') {
      items = await readCards(Music, window);
    } else {
      const [clips, concerts] = await Promise.all([readCards(Clip, window, true), readCards(Concert, window, true)]);
      const clipIds = new Set(clips.map(({ id }) => Number(id)));
      const concertIds = new Set(concerts.map(({ id }) => Number(id)));
      items = clips.filter(({ id }) => !concertIds.has(Number(id)))
        .map((clip) => ({ ...clip, type: clip.type || 'klip' }))
        .concat(concerts.filter(({ id }) => !clipIds.has(Number(id)))
          .map((concert) => ({ ...concert, type: concert.type || 'konsert' })));
    }
  }
  const artistIds = [...new Set(items.flatMap(({ artistId }) => artistIdsOf(artistId)))];
  const artists = artistIds.length
    ? await Artist.find({ id: { $in: artistIds } }, { _id: 0, id: 1, name: 1 }).lean()
    : [];
  const byArtist = new Map(artists.map(({ id, name }) => [String(id), typeof name === 'string' ? name.trim() : '']));
  const byId = new Map(items.map((item) => [Number(item.id), item]));
  const cards = window.map((id) => byId.get(id)).filter(Boolean).map((item) => ({
    ...item,
    artistName: artistIdsOf(item.artistId).map((id) => byArtist.get(id) || id).join(' & '),
  }));
  return { items: cards, total: ids.length, nextOffset, hasMore: nextOffset < ids.length, version: currentVersion };
}

module.exports = { getMovieSoundtrackWindow };
