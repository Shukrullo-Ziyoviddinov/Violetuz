'use strict';

const Album = require('../../../models/Album.model');
const Artist = require('../../../models/Artist.model');
const { badRequest, notFound } = require('../../../utils/errors');

const ALBUM_SELECT = 'id title img artist artistId';

const locStr = (value, max) => {
  const text = String(value || '').trim().slice(0, max);
  return { uz: text, ru: text };
};

const snapshotAlbum = (album, namesById = new Map()) => {
  const id = String(album?.id || '').trim();
  const title = String(album?.title || '').trim().slice(0, 160);
  if (!id || !title) return null;
  const artistIds = Array.isArray(album?.artistId)
    ? album.artistId.map((item) => String(item || '').trim()).filter(Boolean)
    : String(album?.artistId || '').trim() ? [String(album.artistId).trim()] : [];
  const fromIds = artistIds
    .map((item) => String(namesById.get(item) || '').trim())
    .filter(Boolean)
    .join(' & ');
  const meta = (fromIds || String(album?.artist || '').trim()).slice(0, 160);
  return {
    kind: 'album',
    id,
    path: `/music/album/${id}`.slice(0, 180),
    title: locStr(title, 160),
    poster: locStr(album?.img, 500),
    meta: locStr(meta, 160),
  };
};

const loadAlbumArtistNames = async (albums) => {
  const ids = [];
  const seen = new Set();
  for (const row of Array.isArray(albums) ? albums : []) {
    const list = Array.isArray(row?.artistId)
      ? row.artistId
      : String(row?.artistId || '').trim() ? [row.artistId] : [];
    for (const item of list) {
      const id = String(item || '').trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
    }
  }
  if (!ids.length) return new Map();
  const rows = await Artist.find({ id: { $in: ids } }).select('id name').lean();
  const map = new Map();
  for (const row of rows) {
    const id = String(row?.id || '').trim();
    const name = String(row?.name || '').trim();
    if (id && name) map.set(id, name);
  }
  return map;
};

const resolveAlbumShare = async (raw) => {
  const numericId = Number(raw?.id);
  if (!Number.isInteger(numericId) || numericId <= 0) throw badRequest('Albom noto‘g‘ri');
  const album = await Album.findOne({ id: numericId }).select(ALBUM_SELECT).lean();
  if (!album) throw notFound('Albom topilmadi');
  const names = await loadAlbumArtistNames([album]);
  const card = snapshotAlbum(album, names);
  if (!card) throw badRequest('Albom yuborilmaydi');
  return card;
};

module.exports = {
  snapshotAlbum,
  resolveAlbumShare,
  ALBUM_SELECT,
  loadAlbumArtistNames,
};
