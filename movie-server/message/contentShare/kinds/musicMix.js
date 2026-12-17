'use strict';

const Music = require('../../../models/Music.model');
const { MusicMix } = require('../../../music-mixes/models');
const { badRequest, notFound } = require('../../../utils/errors');
const { normalizeMixContentType } = require('../../../music-mixes/contentType');
const { findMixShareByToken } = require('../../../music-mixes/repositories/mixShare.repository');
const { createUserMixShare } = require('../../../music-mixes/services/createMixShare.service');

const POSTER_MAX = 500;
const COVER_LIMIT = 4;

const locStr = (value, max) => {
  const text = String(value || '').trim().slice(0, max);
  return { uz: text, ru: text };
};

const uniqueCovers = (imgs) => {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(imgs) ? imgs : []) {
    const img = String(raw || '').trim().slice(0, POSTER_MAX);
    if (!img || seen.has(img)) continue;
    seen.add(img);
    out.push(img);
    if (out.length >= COVER_LIMIT) break;
  }
  return out;
};

const posterSrcOf = (share) => {
  const catalog = String(share?.img || '').trim();
  if (catalog) return catalog.slice(0, POSTER_MAX);
  const cover = String(share?.coverImg || '').trim();
  if (cover && cover.length <= POSTER_MAX) return cover;
  return '';
};

const mixTitleOf = (genre) => {
  const name = String(genre || '').trim();
  if (!name) return locStr('Mix', 160);
  return {
    uz: `${name} janerdagi mixlar`.slice(0, 160),
    ru: `Миксы жанра ${name}`.slice(0, 160),
  };
};

const idsFromRows = (rows, leadId) => {
  const ids = [];
  const seen = new Set();
  for (const row of Array.isArray(rows) ? rows : []) {
    const n = Number(row?.contentId);
    if (!Number.isInteger(n) || n <= 0 || seen.has(n)) continue;
    seen.add(n);
    ids.push(n);
  }
  if (!ids.length) {
    const n = Number(leadId);
    if (Number.isInteger(n) && n > 0) ids.push(n);
  }
  return ids;
};

const trackIdsOf = (share) => idsFromRows(share?.tracks, share?.leadId);

const liveMixTrackIds = async (share) => {
  const userId = share?.ownerUserId;
  const genre = String(share?.genre || '').trim();
  if (!userId || !genre) return trackIdsOf(share);
  const query = {
    userId,
    genre: { $regex: `^${genre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    $or: [{ contentType: 'music' }, { contentType: { $exists: false } }],
  };
  const rows = await MusicMix.find(query)
    .select({ contentId: 1, position: 1, _id: 0 })
    .sort({ position: 1 })
    .lean();
  const ids = idsFromRows(rows, share?.leadId);
  return ids.length ? ids : trackIdsOf(share);
};

const loadCoverImgs = async (share) => {
  const ids = await liveMixTrackIds(share);
  if (!ids.length) return uniqueCovers([posterSrcOf(share)]);
  const rows = await Music.find({ id: { $in: ids } }).select('id img').lean();
  const byId = new Map();
  for (const row of rows) {
    const img = String(row?.img || '').trim();
    if (img) byId.set(String(row.id), img);
  }
  const ordered = [];
  for (const id of ids) {
    const img = byId.get(String(id));
    if (img) ordered.push(img);
  }
  const covers = uniqueCovers(ordered);
  if (covers.length) return covers;
  return uniqueCovers([posterSrcOf(share)]);
};

const snapshotMusicMix = (share) => {
  const token = String(share?.token || '').trim();
  const type = normalizeMixContentType(share?.contentType);
  const leadId = String(share?.leadId || share?.tracks?.[0]?.contentId || '').trim();
  const genre = String(share?.genre || '').trim();
  if (!token || type !== 'music' || !leadId || !genre) return null;
  const covers = uniqueCovers(share?.covers).length
    ? uniqueCovers(share.covers)
    : uniqueCovers([posterSrcOf(share)]);
  const path = `/music/${leadId}?ms=${encodeURIComponent(token)}`.slice(0, 180);
  const count = Number(share?.trackCount ?? share?.tracks?.length);
  return {
    kind: 'musicMix',
    id: token.slice(0, 64),
    path,
    title: mixTitleOf(genre),
    poster: locStr(covers[0] || '', POSTER_MAX),
    meta: locStr(genre, 160),
    covers,
    ...(Number.isFinite(count) && count > 0 ? { count } : {}),
    badge: 'Mix',
  };
};

const cardFromShare = async (share) => {
  if (!share) return null;
  const covers = await loadCoverImgs(share);
  return snapshotMusicMix({
    ...share,
    covers,
    img: covers[0] || '',
    coverImg: covers[0] || share.coverImg,
    trackCount: share.trackCount ?? share.tracks?.length,
  });
};

const resolveMusicMixShare = async (raw, userId) => {
  const token = String(raw?.id || raw?.token || '').trim();
  const genre = String(raw?.genre || '').trim();
  if (!token && !genre) throw badRequest('Mix noto‘g‘ri');

  let share = token ? await findMixShareByToken(token) : null;
  if (share?.expired) share = null;
  if (share && normalizeMixContentType(share.contentType) !== 'music') {
    throw badRequest('Hozircha yuborilmaydi');
  }
  let card = await cardFromShare(share);
  if (card) return card;

  if (!userId || !genre) throw notFound('Mix topilmadi');
  try {
    const created = await createUserMixShare({
      userId,
      contentType: 'music',
      genre,
    });
    card = await cardFromShare({
      token: created?.token,
      contentType: 'music',
      leadId: created?.leadId,
      genre: created?.genre,
      coverImg: created?.coverImg,
      tracks: created?.tracks,
      trackCount: created?.trackCount,
    });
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
  trackIdsOf,
  idsFromRows,
  uniqueCovers,
};
