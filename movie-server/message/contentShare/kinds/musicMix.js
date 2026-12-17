'use strict';

const { badRequest, notFound } = require('../../../utils/errors');
const { normalizeMixContentType } = require('../../../music-mixes/contentType');
const { findMixShareByToken } = require('../../../music-mixes/repositories/mixShare.repository');
const { createUserMixShare } = require('../../../music-mixes/services/createMixShare.service');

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
  const leadId = String(share?.leadId || share?.tracks?.[0]?.contentId || '').trim();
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

const cardFromCreated = (created) => snapshotMusicMix({
  token: created?.token,
  contentType: 'music',
  leadId: created?.leadId,
  genre: created?.genre,
  coverImg: created?.coverImg,
});

const resolveMusicMixShare = async (raw, userId) => {
  const token = String(raw?.id || raw?.token || '').trim();
  const genre = String(raw?.genre || '').trim();
  if (!token && !genre) throw badRequest('Mix noto‘g‘ri');

  let share = token ? await findMixShareByToken(token) : null;
  if (share?.expired) share = null;
  if (share && normalizeMixContentType(share.contentType) !== 'music') {
    throw badRequest('Hozircha yuborilmaydi');
  }
  let card = snapshotMusicMix(share);
  if (card) return card;

  if (!userId || !genre) throw notFound('Mix topilmadi');
  try {
    const created = await createUserMixShare({
      userId,
      contentType: 'music',
      genre,
    });
    card = cardFromCreated(created);
  } catch (err) {
    if (err?.status) throw err;
    throw notFound('Mix topilmadi');
  }
  if (!card) throw badRequest('Mix yuborilmaydi');
  return card;
};

module.exports = {
  snapshotMusicMix,
  resolveMusicMixShare,
};
