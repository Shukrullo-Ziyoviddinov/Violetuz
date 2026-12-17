'use strict';

const Concert = require('../../../models/Concert.model');
const Artist = require('../../../models/Artist.model');
const { badRequest, notFound } = require('../../../utils/errors');

const CONCERT_SELECT = 'id title img artistId';

const locStr = (value, max) => {
  const text = String(value || '').trim().slice(0, max);
  return { uz: text, ru: text };
};

const snapshotConcert = (concert, namesById = new Map()) => {
  const id = String(concert?.id || '').trim();
  const title = String(concert?.title || '').trim().slice(0, 160);
  if (!id || !title) return null;
  const artistIds = Array.isArray(concert?.artistId)
    ? concert.artistId.map((item) => String(item || '').trim()).filter(Boolean)
    : String(concert?.artistId || '').trim() ? [String(concert.artistId).trim()] : [];
  const meta = artistIds
    .map((item) => String(namesById.get(item) || '').trim())
    .filter(Boolean)
    .join(' & ')
    .slice(0, 160);
  return {
    kind: 'concert',
    id,
    path: `/music/video/${id}`.slice(0, 180),
    title: locStr(title, 160),
    poster: locStr(concert?.img, 500),
    meta: locStr(meta, 160),
  };
};

const loadConcertArtistNames = async (concerts) => {
  const ids = [];
  const seen = new Set();
  for (const row of Array.isArray(concerts) ? concerts : []) {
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

const resolveConcertShare = async (raw) => {
  const numericId = Number(raw?.id);
  if (!Number.isInteger(numericId) || numericId <= 0) throw badRequest('Konsert noto‘g‘ri');
  const concert = await Concert.findOne({ id: numericId }).select(CONCERT_SELECT).lean();
  if (!concert) throw notFound('Konsert topilmadi');
  const names = await loadConcertArtistNames([concert]);
  const card = snapshotConcert(concert, names);
  if (!card) throw badRequest('Konsert yuborilmaydi');
  return card;
};

module.exports = {
  snapshotConcert,
  resolveConcertShare,
  CONCERT_SELECT,
  loadConcertArtistNames,
};
