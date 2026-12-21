'use strict';

const ShortVideo = require('../../../models/ShortVideo.model');
const MusicShort = require('../../../models/MusicShort.model');
const { badRequest, notFound } = require('../../../utils/errors');

const SHORT_VIDEO_SELECT = 'id video';
const MUSIC_SHORT_SELECT = 'id video';

const locOf = (value, max) => ({
  uz: String(value?.uz || '').trim().slice(0, max),
  ru: String(value?.ru || '').trim().slice(0, max),
});

const snapshotShort = (row) => {
  const id = String(row?.id || '').trim();
  if (!id) return null;
  return {
    kind: 'shorts',
    id,
    path: `/shorts?shortId=${id}`.slice(0, 180),
    title: { uz: 'Shorts', ru: 'Shorts' },
    poster: locOf(row?.video, 500),
    meta: { uz: '', ru: '' },
  };
};

const resolveShortsShare = async (raw) => {
  const numericId = Number(raw?.id);
  if (!Number.isInteger(numericId) || numericId <= 0) throw badRequest('Shorts noto‘g‘ri');
  let row = await ShortVideo.findOne({ id: numericId }).select(SHORT_VIDEO_SELECT).lean();
  if (!row) {
    row = await MusicShort.findOne({ id: numericId }).select(MUSIC_SHORT_SELECT).lean();
  }
  if (!row) throw notFound('Shorts topilmadi');
  const card = snapshotShort(row);
  if (!card) throw badRequest('Shorts yuborilmaydi');
  return card;
};

module.exports = {
  SHORT_VIDEO_SELECT,
  MUSIC_SHORT_SELECT,
  snapshotShort,
  resolveShortsShare,
};
