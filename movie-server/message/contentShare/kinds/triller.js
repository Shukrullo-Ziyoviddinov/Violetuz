'use strict';

const Triller = require('../../../models/Triller.model');
const { badRequest, notFound } = require('../../../utils/errors');

const TRILLER_SELECT = 'id title videoImg';

const locOf = (value, max) => ({
  uz: String(value?.uz || '').trim().slice(0, max),
  ru: String(value?.ru || '').trim().slice(0, max),
});

const snapshotTriller = (triller) => {
  const id = String(triller?.id || '').trim();
  const title = locOf(triller?.title, 160);
  if (!id || !(title.uz || title.ru)) return null;
  return {
    kind: 'triller',
    id,
    path: `/triller/${id}`.slice(0, 180),
    title,
    poster: locOf(triller?.videoImg, 500),
    meta: { uz: '', ru: '' },
  };
};

const resolveTrillerShare = async (raw) => {
  const numericId = Number(raw?.id);
  if (!Number.isInteger(numericId) || numericId <= 0) throw badRequest('Parda ortida noto‘g‘ri');
  const triller = await Triller.findOne({ id: numericId }).select(TRILLER_SELECT).lean();
  if (!triller) throw notFound('Parda ortida topilmadi');
  const card = snapshotTriller(triller);
  if (!card) throw badRequest('Parda ortida yuborilmaydi');
  return card;
};

module.exports = {
  snapshotTriller,
  resolveTrillerShare,
  TRILLER_SELECT,
};
