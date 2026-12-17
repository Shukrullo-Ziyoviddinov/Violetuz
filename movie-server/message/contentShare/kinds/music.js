'use strict';

const Music = require('../../../models/Music.model');
const Artist = require('../../../models/Artist.model');
const { badRequest, notFound } = require('../../../utils/errors');

const MUSIC_SELECT = 'id title img artistId';

const locStr = (value, max) => {
  const text = String(value || '').trim().slice(0, max);
  return { uz: text, ru: text };
};

const snapshotMusic = (track, namesById = new Map()) => {
  const id = String(track?.id || '').trim();
  const title = String(track?.title || '').trim().slice(0, 160);
  if (!id || !title) return null;
  const artistIds = Array.isArray(track?.artistId)
    ? track.artistId.map((item) => String(item || '').trim()).filter(Boolean)
    : String(track?.artistId || '').trim() ? [String(track.artistId).trim()] : [];
  const meta = artistIds
    .map((item) => String(namesById.get(item) || '').trim())
    .filter(Boolean)
    .join(' & ')
    .slice(0, 160);
  return {
    kind: 'music',
    id,
    path: `/music/${id}`.slice(0, 180),
    title: locStr(title, 160),
    poster: locStr(track?.img, 500),
    meta: locStr(meta, 160),
  };
};

const loadMusicArtistNames = async (tracks) => {
  const ids = [];
  const seen = new Set();
  for (const row of Array.isArray(tracks) ? tracks : []) {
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

const resolveMusicShare = async (raw) => {
  const numericId = Number(raw?.id);
  if (!Number.isInteger(numericId) || numericId <= 0) throw badRequest('Musiqa noto‘g‘ri');
  const track = await Music.findOne({ id: numericId }).select(MUSIC_SELECT).lean();
  if (!track) throw notFound('Musiqa topilmadi');
  const names = await loadMusicArtistNames([track]);
  const card = snapshotMusic(track, names);
  if (!card) throw badRequest('Musiqa yuborilmaydi');
  return card;
};

module.exports = {
  snapshotMusic,
  resolveMusicShare,
  MUSIC_SELECT,
  loadMusicArtistNames,
};
