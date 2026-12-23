'use strict';

const { badRequest } = require('../../utils/errors');
const { resolveMovieShare } = require('./kinds/movie');
const { resolveTrailerShare } = require('./kinds/trailer');
const { resolveTrillerShare } = require('./kinds/triller');
const { resolveShortsShare } = require('./kinds/shorts');
const { resolvePostShare } = require('./kinds/post');
const { resolveChannelShare } = require('./kinds/channel');
const { resolveClipShare } = require('./kinds/clip');
const { resolveConcertShare } = require('./kinds/concert');
const { resolveMusicShare } = require('./kinds/music');
const { resolveAlbumShare } = require('./kinds/album');
const { resolveMusicMixShare } = require('./kinds/musicMix');
const { resolveClipMixShare } = require('./kinds/clipMix');

const CONTENT_SHARE_KINDS = ['movie', 'trailer', 'triller', 'music', 'musicMix', 'clipMix', 'album', 'clip', 'shorts', 'concert', 'post', 'channel'];

const locOut = (value, max) => {
  const uz = String(value?.uz || '').trim().slice(0, max);
  const ru = String(value?.ru || '').trim().slice(0, max);
  if (!uz && !ru) return null;
  return { uz, ru };
};

const toClientContentShare = (row) => {
  const card = row?.contentShare;
  const kind = String(card?.kind || '').trim();
  const id = String(card?.id || '').trim();
  const title = locOut(card?.title, 160);
  if (!kind || !id || !title) return null;
  const age = card?.age == null || card.age === '' ? null : Number(card.age);
  const rating = card?.rating == null || card.rating === '' ? null : Number(card.rating);
  return {
    kind,
    id,
    path: String(card.path || '').trim().slice(0, 180),
    title,
    poster: locOut(card?.poster, 500) || { uz: '', ru: '' },
    meta: locOut(card?.meta, 160) || { uz: '', ru: '' },
    covers: (Array.isArray(card?.covers) ? card.covers : [])
      .map((src) => String(src || '').trim().slice(0, 500))
      .filter(Boolean)
      .slice(0, 4),
    ...(Number.isFinite(age) ? { age } : {}),
    ...(Number.isFinite(rating) ? { rating } : {}),
    ...(Number.isFinite(Number(card?.count)) && (Number(card.count) > 0 || kind === 'channel') ? { count: Math.max(0, Number(card.count)) } : {}),
    badge: String(card.badge || '').trim().slice(0, 12),
    ...(card?.post && typeof card.post === 'object' ? { post: card.post } : {}),
  };
};

const contentSharePreview = (card) => {
  const title = card?.title;
  if (typeof title === 'string') return String(title).trim();
  return String(title?.uz || title?.ru || '').trim();
};

const contentSharePoster = (card) => {
  const poster = card?.poster;
  if (typeof poster === 'string') return String(poster).trim();
  return String(poster?.uz || poster?.ru || '').trim();
};

const contentSharePinKind = (card) => {
  const kind = String(card?.kind || '').trim();
  if (kind === 'movie' || kind === 'trailer' || kind === 'triller' || kind === 'shorts' || kind === 'post' || kind === 'channel' || kind === 'clip' || kind === 'concert' || kind === 'music' || kind === 'album' || kind === 'musicMix' || kind === 'clipMix') return kind;
  return '';
};

const contentSharePinText = (card) => {
  const kind = contentSharePinKind(card);
  if (kind === 'movie') return 'Kino';
  if (kind === 'trailer') return 'Treyler';
  if (kind === 'triller') return 'Parda ortida';
  if (kind === 'shorts') return 'Shorts';
  if (kind === 'post') return 'Post';
  if (kind === 'channel') return 'Kanal';
  if (kind === 'clip') return 'Klip';
  if (kind === 'concert') return 'Konsert';
  if (kind === 'music') return 'Musiqa';
  if (kind === 'album') return 'Albom';
  if (kind === 'musicMix' || kind === 'clipMix') return 'Mix';
  return '';
};

const paintMovieReply = (reply, source) => {
  if (!reply) return reply;
  const card = source?.contentShare;
  if (!contentSharePinKind(card)) return reply;
  const poster = contentSharePoster(card);
  const text = contentSharePinText(card) || reply.text;
  const media = String(card?.kind || '').trim() === 'shorts'
    ? { url: poster }
    : { ...(reply.video && reply.video.url ? reply.video : {}), poster };
  return {
    ...reply,
    ...(text ? { text } : {}),
    ...(poster ? { video: media } : {}),
  };
};

const resolveContentShare = async (raw, userId) => {
  if (raw == null || raw === false) return null;
  if (typeof raw !== 'object') throw badRequest('Kontent noto‘g‘ri');
  const rawKind = String(raw.kind || '').trim().toLowerCase();
  const kind = rawKind === 'konsert' ? 'concert'
    : rawKind === 'klip' ? 'clip'
    : rawKind === 'treyler' ? 'trailer'
    : rawKind === 'short' ? 'shorts'
    : rawKind === 'kanal' ? 'channel'
    : rawKind === 'albom' ? 'album'
    : rawKind === 'clipmix' || rawKind === 'klipmix' ? 'clipMix'
    : rawKind === 'musicmix' || rawKind === 'mix' ? 'musicMix'
    : rawKind;
  if (!kind) return null;
  if (kind === 'movie') return resolveMovieShare(raw);
  if (kind === 'trailer') return resolveTrailerShare(raw);
  if (kind === 'triller') return resolveTrillerShare(raw);
  if (kind === 'shorts') return resolveShortsShare(raw);
  if (kind === 'post') return resolvePostShare(raw);
  if (kind === 'channel') return resolveChannelShare(raw);
  if (kind === 'clip') return resolveClipShare(raw);
  if (kind === 'concert') return resolveConcertShare(raw);
  if (kind === 'music') return resolveMusicShare(raw);
  if (kind === 'album') return resolveAlbumShare(raw);
  if (kind === 'musicMix') return resolveMusicMixShare(raw, userId);
  if (kind === 'clipMix') return resolveClipMixShare(raw, userId);
  if (CONTENT_SHARE_KINDS.includes(kind)) throw badRequest('Hozircha yuborilmaydi');
  throw badRequest('Kontent noto‘g‘ri');
};

const hasContentShare = (row) => Boolean(toClientContentShare(row)?.kind);

module.exports = {
  CONTENT_SHARE_KINDS,
  resolveContentShare,
  toClientContentShare,
  contentSharePreview,
  contentSharePoster,
  contentSharePinKind,
  contentSharePinText,
  paintMovieReply,
  hasContentShare,
};
