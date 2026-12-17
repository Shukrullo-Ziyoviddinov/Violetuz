'use strict';

const { badRequest, notFound } = require('../../../utils/errors');
const { normalizeMixContentType } = require('../../../music-mixes/contentType');
const { getMixShareByToken } = require('../../../music-mixes/services/getMixShare.service');

const locStr = (value, max) => {
  const text = String(value || '').trim().slice(0, max);
  return { uz: text, ru: text };
};

const mixTitleOf = (genre) => {
  const name = String(genre || '').trim();
  if (!name) return locStr('Mix', 160);
  return {
    uz: `${name} janerdagi mixlar`.slice(0, 160),
    ru: `Миксы жанра ${name}`.slice(0, 160),
  };
};

const snapshotMusicMix = (share) => {
  const token = String(share?.token || '').trim();
  const type = normalizeMixContentType(share?.contentType);
  const leadId = String(share?.leadId || '').trim();
  const genre = String(share?.genre || '').trim();
  if (!token || type !== 'music' || !leadId || !genre) return null;
  const path = `/music/${leadId}?ms=${encodeURIComponent(token)}`.slice(0, 180);
  return {
    kind: 'musicMix',
    id: token.slice(0, 64),
    path,
    title: mixTitleOf(genre),
    poster: locStr(share?.coverImg, 500),
    meta: locStr(genre, 160),
  };
};

const resolveMusicMixShare = async (raw) => {
  const token = String(raw?.id || raw?.token || '').trim();
  if (!token) throw badRequest('Mix noto‘g‘ri');
  const share = await getMixShareByToken(token);
  if (!share || share.expired) throw notFound('Mix topilmadi');
  if (normalizeMixContentType(share.contentType) !== 'music') {
    throw badRequest('Hozircha yuborilmaydi');
  }
  const card = snapshotMusicMix(share);
  if (!card) throw badRequest('Mix yuborilmaydi');
  return card;
};

module.exports = {
  snapshotMusicMix,
  resolveMusicMixShare,
};
