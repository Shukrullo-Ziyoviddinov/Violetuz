'use strict';

const Music = require('../models/Music.model');
const Album = require('../models/Album.model');
const Clip = require('../models/Clip.model');
const Concert = require('../models/Concert.model');
const Artist = require('../models/Artist.model');

const CARD_SELECT = Object.freeze({
  music: Object.freeze({
    _id: 0,
    id: 1,
    channelId: 1,
    title: 1,
    img: 1,
    artist: 1,
    artistId: 1,
    audio: 1,
    durationSec: 1,
    categoryNameMusic: 1,
    genre: 1,
    language: 1,
    country: 1,
    year: 1,
    type: 1,
    clipId: 1,
    lyricsText: 1,
  }),
  album: Object.freeze({
    _id: 0,
    id: 1,
    title: 1,
    img: 1,
    artistId: 1,
    artist: 1,
    categoryNameMusic: 1,
    genre: 1,
    language: 1,
    country: 1,
    year: 1,
    songs: 1,
    description: 1,
  }),
  clip: Object.freeze({
    _id: 0,
    id: 1,
    title: 1,
    img: 1,
    video: 1,
    artistId: 1,
    categoryNameMusic: 1,
    genre: 1,
    language: 1,
    country: 1,
    year: 1,
    type: 1,
    durationSec: 1,
    musicId: 1,
    movieId: 1,
  }),
  concert: Object.freeze({
    _id: 0,
    id: 1,
    title: 1,
    img: 1,
    video: 1,
    artistId: 1,
    categoryNameMusic: 1,
    genre: 1,
    language: 1,
    country: 1,
    year: 1,
    type: 1,
    durationSec: 1,
    musicId: 1,
    movieId: 1,
  }),
});

const ARTIST_SELECT = Object.freeze({
  _id: 0,
  id: 1,
  name: 1,
  imgArtist: 1,
  img: 1,
  description: 1,
});

const normalizeType = (raw) => {
  const value = String(raw || 'music').trim().toLowerCase();
  if (value === 'album' || value === 'musicalbom' || value === 'music_album') return 'album';
  if (value === 'clip' || value === 'klip') return 'clip';
  if (value === 'concert' || value === 'konsert') return 'concert';
  return 'music';
};

const MODEL_BY_TYPE = Object.freeze({
  music: Music,
  album: Album,
  clip: Clip,
  concert: Concert,
});

const collectArtistIds = (items = []) => {
  const ids = new Set();
  for (const item of items || []) {
    const raw = item?.artistId;
    if (Array.isArray(raw)) {
      for (const entry of raw) {
        const s = String(entry ?? '').trim();
        if (s) ids.add(s);
      }
    } else if (raw != null && String(raw).trim()) {
      ids.add(String(raw).trim());
    }
  }
  return [...ids];
};

const fetchArtistsForItems = async (items = []) => {
  const ids = collectArtistIds(items);
  if (!ids.length) return [];
  const rows = await Artist.find({ id: { $in: ids } })
    .select(ARTIST_SELECT)
    .lean();
  return rows || [];
};

const fetchCardsByTypeAndIds = async (type, ids = []) => {
  const normalized = normalizeType(type);
  const Model = MODEL_BY_TYPE[normalized];
  const numericIds = [...new Set(
    (ids || []).map((v) => Number(v)).filter((n) => Number.isSafeInteger(n) && n > 0)
  )];
  if (!Model || !numericIds.length) return new Map();

  const docs = await Model.find({ id: { $in: numericIds } })
    .select(CARD_SELECT[normalized])
    .lean();
  return new Map((docs || []).map((doc) => [String(doc.id), doc]));
};

/**
 * Hydrates a paged slice of recommendation rows with `card` + resolves `artists`.
 * Keeps all original row properties intact so existing API contracts never break.
 */
const hydrateMusicWindowRows = async (rows = [], defaultType = 'music') => {
  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) return { items: [], artists: [] };

  const idsByType = new Map();
  for (const row of list) {
    const type = normalizeType(row?.contentType || defaultType);
    const id = Number(row?.contentId ?? row?.id);
    if (!Number.isSafeInteger(id) || id <= 0) continue;
    if (!idsByType.has(type)) idsByType.set(type, []);
    idsByType.get(type).push(id);
  }

  const mapsByType = new Map();
  await Promise.all(
    [...idsByType.entries()].map(async ([type, ids]) => {
      mapsByType.set(type, await fetchCardsByTypeAndIds(type, ids));
    })
  );

  const hydratedCards = [];
  const items = list.map((row) => {
    const type = normalizeType(row?.contentType || defaultType);
    const id = String(row?.contentId ?? row?.id ?? '');
    const card = mapsByType.get(type)?.get(id) || null;
    if (card) hydratedCards.push(card);
    return card ? { ...row, card } : row;
  });

  const artists = await fetchArtistsForItems(hydratedCards);
  return { items, artists };
};

/**
 * Hydrates a paged slice of artist ranking rows with full `Artist` fields.
 */
const hydrateArtistWindowRows = async (rows = []) => {
  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) return [];

  const ids = [...new Set(
    list.map((row) => String(row?.artistId ?? row?.id ?? '').trim()).filter(Boolean)
  )];
  if (!ids.length) return list;

  const docs = await Artist.find({ id: { $in: ids } })
    .select(ARTIST_SELECT)
    .lean();
  const byId = new Map((docs || []).map((doc) => [String(doc.id), doc]));

  return list.map((row) => {
    const id = String(row?.artistId ?? row?.id ?? '').trim();
    const artist = byId.get(id) || null;
    return artist ? { ...row, artist } : row;
  });
};

/**
 * Attaches up to 4 cover URLs to each mix in a paged slice.
 */
const hydrateMixCovers = async (mixes = []) => {
  const list = Array.isArray(mixes) ? mixes : [];
  if (!list.length) return [];

  const musicIds = [];
  const clipIds = [];
  for (const mix of list) {
    const isClip = normalizeType(mix?.contentType) === 'clip';
    for (const track of (mix?.tracks || []).slice(0, 8)) {
      const id = Number(track?.contentId);
      if (!Number.isSafeInteger(id) || id <= 0) continue;
      if (isClip) clipIds.push(id);
      else musicIds.push(id);
    }
  }

  const [musicDocs, clipDocs] = await Promise.all([
    musicIds.length
      ? Music.find({ id: { $in: [...new Set(musicIds)] } }).select({ _id: 0, id: 1, img: 1 }).lean()
      : Promise.resolve([]),
    clipIds.length
      ? Clip.find({ id: { $in: [...new Set(clipIds)] } }).select({ _id: 0, id: 1, img: 1 }).lean()
      : Promise.resolve([]),
  ]);

  const musicImgById = new Map((musicDocs || []).map((d) => [String(d.id), d.img || '']));
  const clipImgById = new Map((clipDocs || []).map((d) => [String(d.id), d.img || '']));

  return list.map((mix) => {
    const isClip = normalizeType(mix?.contentType) === 'clip';
    const map = isClip ? clipImgById : musicImgById;
    const covers = [];
    for (const row of mix?.tracks || []) {
      if (covers.length >= 4) break;
      const src = map.get(String(row?.contentId)) || '';
      if (src && !covers.includes(src)) covers.push(src);
    }
    return { ...mix, covers };
  });
};

module.exports = {
  CARD_SELECT,
  ARTIST_SELECT,
  fetchArtistsForItems,
  fetchCardsByTypeAndIds,
  hydrateMusicWindowRows,
  hydrateArtistWindowRows,
  hydrateMixCovers,
};
