'use strict';

const Clip = require('../../../models/Clip.model');
const Artist = require('../../../models/Artist.model');
const { badRequest, notFound } = require('../../../utils/errors');

const CLIP_SELECT = 'id title img artistId';

const locStr = (value, max) => {
  const text = String(value || '').trim().slice(0, max);
  return { uz: text, ru: text };
};

const artistIdsOf = (value) => {
  if (Array.isArray(value)) return value.map((id) => String(id || '').trim()).filter(Boolean);
  const one = String(value || '').trim();
  return one ? [one] : [];
};

const namesOf = (ids, byId) => ids
  .map((id) => String(byId.get(id) || '').trim())
  .filter(Boolean)
  .join(' & ')
  .slice(0, 160);

const snapshotClip = (clip, namesById = new Map()) => {
  const id = String(clip?.id || '').trim();
  const title = String(clip?.title || '').trim().slice(0, 160);
  if (!id || !title) return null;
  const names = namesOf(artistIdsOf(clip?.artistId), namesById);
  return {
    kind: 'clip',
    id,
    path: `/music/video/${id}`.slice(0, 180),
    title: locStr(title, 160),
    poster: locStr(clip?.img, 500),
    meta: locStr(names, 160),
  };
};

const loadArtistNames = async (clips) => {
  const ids = [];
  const seen = new Set();
  for (const clip of Array.isArray(clips) ? clips : []) {
    for (const id of artistIdsOf(clip?.artistId)) {
      if (seen.has(id)) continue;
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

const resolveClipShare = async (raw) => {
  const numericId = Number(raw?.id);
  if (!Number.isInteger(numericId) || numericId <= 0) throw badRequest('Klip noto‘g‘ri');
  const clip = await Clip.findOne({ id: numericId }).select(CLIP_SELECT).lean();
  if (!clip) throw notFound('Klip topilmadi');
  const names = await loadArtistNames([clip]);
  const card = snapshotClip(clip, names);
  if (!card) throw badRequest('Klip yuborilmaydi');
  return card;
};

module.exports = {
  snapshotClip,
  resolveClipShare,
  CLIP_SELECT,
  loadArtistNames,
};
