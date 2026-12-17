'use strict';

const { ChatMessage } = require('./models');
const { cleanText, ensureConversation, isUserId, loadPeer, toClientMessage } = require('./thread');
const { isEitherBlocked } = require('./block');
const { publishChatMessage, toLiveMessage } = require('./live');
const { badRequest } = require('../utils/errors');
const { clipsOf, clipList } = require('./clips');
const { queueLinkPreview } = require('./link');
const { R2_PUBLIC_URL } = require('../config/env');
const { resolveGroupShare } = require('../groups/services/group.shareCard');
const { resolveContentShare, contentSharePoster, contentSharePinText } = require('./contentShare');

/**
 * Xabarni saqlaydi, keyin ikkala ochiq sahifaga yuboradi.
 */
const clip = (value, max) => String(value || '').trim().slice(0, max);

const loadReply = async (conversationId, rawReply) => {
  const replyId = clip(rawReply?.id || rawReply?.messageId, 64);
  if (!replyId || !isUserId(replyId)) return null;
  const source = await ChatMessage.findOne({
    _id: replyId,
    conversationId,
  }).select('senderId text animated animationId gif sticker video voice photos clips groupShare contentShare').lean();
  const sharePoster = contentSharePoster(source?.contentShare);
  const sourceText = clip(source?.text, 2000)
    || clip(source?.groupShare?.name, 80)
    || clip(contentSharePinText(source?.contentShare), 160)
    || (source?.sticker ? 'Stiker' : source?.gif ? 'GIF' : source?.voice?.duration ? 'Ovozli xabar' : source?.photos?.length ? 'Rasm' : source?.clips?.length || source?.video?.url ? 'Video' : '');
  if (!sourceText) return null;
  const sourceAnimationId = animationIdOf(source?.animationId);
  const sourceGif = gifOf(source?.gif);
  const sourceSticker = stickerOf(source?.sticker);
  const sourceClips = clipList(source).map((item) => ({
    url: item.url,
    poster: item.poster,
    width: item.width,
    height: item.height,
  }));
  const photo = clip((Array.isArray(source?.photos) ? source.photos : []).map((item) => item?.url || item).find(Boolean), 500);
  return {
    messageId: String(source._id),
    senderId: String(source.senderId || ''),
    text: sourceText,
    ...(source.animated || sourceAnimationId ? { animated: true } : {}),
    ...(sourceAnimationId ? { animationId: sourceAnimationId } : {}),
    ...(sourceGif ? { gif: sourceGif } : {}),
    ...(sourceSticker ? { sticker: sourceSticker } : {}),
    ...(photo ? { photo } : {}),
    ...(source.video?.url ? {
      video: {
        url: String(source.video.url),
        duration: Number(source.video.duration) || 0,
        start: Number(source.video.start) || 0,
        ...(source.video.poster ? { poster: String(source.video.poster) } : {}),
      },
    } : sharePoster ? { video: { poster: sharePoster } } : {}),
    ...(sourceClips.length ? { clips: sourceClips } : {}),
  };
};

const ANIMATION_ID_RE = /^[0-9]{1,12}$/;

const animationIdOf = (value) => {
  const id = String(value || '').trim();
  return ANIMATION_ID_RE.test(id) ? id : '';
};

const stickerOf = (value) => {
  const name = String(value || '').trim();
  if (!name || name.length > 180) return '';
  if (name.includes('/') || name.includes('\\') || name.includes('..')) return '';
  if (!/\.tgs$/i.test(name)) return '';
  return name;
};

const gifNameOf = (value) => {
  const name = String(value || '').trim();
  if (!name || name.length > 180) return '';
  if (name.includes('/') || name.includes('\\') || name.includes('..')) return '';
  if (!/\.(mp4|mov)$/i.test(name)) return '';
  return name;
};

const gifOf = (value) => {
  const raw = String(value || '').trim();
  const base = String(R2_PUBLIC_URL || '').replace(/\/+$/, '');
  const nameFromUrl = () => {
    if (!base || !raw.startsWith(`${base}/`) || raw.includes('?')) return '';
    try {
      const key = decodeURIComponent(raw.slice(base.length + 1));
      if (!key.startsWith('chatGifs/') || key.includes('..') || key.includes('\\') || key.includes('//')) return '';
      const name = key.slice('chatGifs/'.length);
      return gifNameOf(name) ? raw.slice(0, 500) : '';
    } catch {
      return '';
    }
  };
  if (/^https?:\/\//i.test(raw)) return nameFromUrl();
  const name = gifNameOf(raw);
  if (!name) return '';
  if (!base) return name;
  return `${base}/chatGifs/${encodeURIComponent(name)}`.slice(0, 500);
};

const VIDEO_MAX_SECONDS = 60;
const VOICE_MAX_SECONDS = 60;

const chatVideoKey = (url, base) => {
  if (!base || !url.startsWith(`${base}/`) || url.includes('?') || url.includes('#')) return '';
  try {
    const key = decodeURIComponent(url.slice(base.length + 1));
    if (!key.startsWith('chatVideos/') || key.includes('..') || key.includes('\\') || key.includes('//')) return '';
    return key;
  } catch {
    return '';
  }
};

const PHOTO_MAX = 10;

const chatPhotoKey = (url, base) => {
  if (!base || !url.startsWith(`${base}/`) || url.includes('?') || url.includes('#')) return '';
  try {
    const key = decodeURIComponent(url.slice(base.length + 1));
    if (!key.startsWith('chatPhotos/') || key.includes('..') || key.includes('\\') || key.includes('//')) return '';
    return key;
  } catch {
    return '';
  }
};

const chatVoiceKey = (url, base) => {
  if (!base || !url.startsWith(`${base}/`) || url.includes('?') || url.includes('#')) return '';
  try {
    const key = decodeURIComponent(url.slice(base.length + 1));
    if (!key.startsWith('chatVoice/') || key.includes('..') || key.includes('\\') || key.includes('//')) return '';
    return key;
  } catch {
    return '';
  }
};

const voiceOf = (raw) => {
  if (raw == null || raw === false) return null;
  if (typeof raw !== 'object') throw badRequest('Ovoz noto‘g‘ri');
  const url = String(raw.url || '').trim();
  const base = String(R2_PUBLIC_URL || '').replace(/\/+$/, '');
  const key = chatVoiceKey(url, base);
  if (!key || !/\.mp3$/i.test(key)) throw badRequest('Ovoz manzili noto‘g‘ri');
  const duration = Number(raw.duration);
  if (!Number.isFinite(duration) || duration <= 0 || duration > VOICE_MAX_SECONDS) {
    throw badRequest('Ovoz noto‘g‘ri');
  }
  return { url, duration: Math.round(duration * 10) / 10 };
};

const photosOf = (raw) => {
  if (raw == null || raw === false) return null;
  if (!Array.isArray(raw)) throw badRequest('Rasm noto‘g‘ri');
  if (!raw.length) return null;
  if (raw.length > PHOTO_MAX) throw badRequest('Rasmlar juda ko‘p');
  const base = String(R2_PUBLIC_URL || '').replace(/\/+$/, '');
  const photos = raw.map((item) => {
    const url = String(typeof item === 'string' ? item : item?.url || '').trim();
    const key = chatPhotoKey(url, base);
    if (!key || !/\.(png|jpe?g|gif|webp|avif)$/i.test(key)) throw badRequest('Rasm manzili noto‘g‘ri');
    return url;
  });
  return [...new Set(photos)];
};

const videoOf = (raw) => {
  if (raw == null || raw === false) return null;
  if (typeof raw !== 'object') throw badRequest('Video noto‘g‘ri');
  const url = String(raw.url || '').trim();
  const base = String(R2_PUBLIC_URL || '').replace(/\/+$/, '');
  const key = chatVideoKey(url, base);
  if (!key || !/\.(mp4|webm|mov)$/i.test(key)) throw badRequest('Video manzili noto‘g‘ri');
  const posterUrl = String(raw.poster || '').trim();
  const posterKey = posterUrl ? chatVideoKey(posterUrl, base) : '';
  if (posterUrl && (!posterKey || !/\.jpe?g$/i.test(posterKey))) throw badRequest('Video manzili noto‘g‘ri');
  const duration = Number(raw.duration);
  const start = Number(raw.start) || 0;
  if (!Number.isFinite(duration) || duration <= 0 || duration > VIDEO_MAX_SECONDS) {
    throw badRequest('Video 1 daqiqadan oshmasligi kerak');
  }
  if (!Number.isFinite(start) || start < 0 || start + duration > VIDEO_MAX_SECONDS + 0.05) {
    throw badRequest('Video 1 daqiqadan oshmasligi kerak');
  }
  return {
    url,
    duration: Math.round(duration * 10) / 10,
    start: Math.round(start * 10) / 10,
    viewOnce: raw.viewOnce === true,
    ...(posterUrl ? { poster: posterUrl } : {}),
  };
};

const sendChatMessage = async (meId, peerId, rawText, rawReply = null, rawAnimated = false, rawAnimationId = '', rawGif = '', rawVideo = null, rawPhotos = null, rawClips = null, rawVoice = null, rawSticker = '', rawGroupShare = null, rawContentShare = null) => {
  const me = String(meId || '').trim().toLowerCase();
  const peer = String(peerId || '').trim().toLowerCase();
  if (!isUserId(me)) throw badRequest('Hisob topilmadi');
  if (me === peer) throw badRequest('O‘zingizga xabar yozilmaydi');
  await loadPeer(peer);
  if (await isEitherBlocked(me, peer)) throw badRequest('Xabar yozib bo‘lmaydi');
  const clips = clipsOf(rawClips);
  const photos = clips ? null : photosOf(rawPhotos);
  const video = clips || photos ? null : videoOf(rawVideo);
  const voice = clips || photos || video ? null : voiceOf(rawVoice);
  const animationId = clips || photos || video || voice ? '' : animationIdOf(rawAnimationId);
  const gif = animationId || clips || photos || video || voice ? '' : gifOf(rawGif);
  const sticker = animationId || gif || clips || photos || video || voice ? '' : stickerOf(rawSticker);
  const groupShare = clips || photos || video || voice || gif || animationId || sticker
    ? null
    : await resolveGroupShare(rawGroupShare);
  const contentShare = clips || photos || video || voice || gif || animationId || sticker || groupShare
    ? null
    : await resolveContentShare(rawContentShare, me);
  const hasMedia = Boolean(clips || photos || video || voice || gif || animationId || sticker || groupShare || contentShare);
  const rawBody = String(rawText || '').trim();
  const text = hasMedia ? (rawBody ? cleanText(rawText) : '') : cleanText(rawText);
  const animated = Boolean(animationId) || (rawAnimated === true && text.length <= 32 && !/\p{L}/u.test(text));
  const conversation = await ensureConversation(me, peer);
  const replyTo = await loadReply(conversation._id, rawReply);
  let row = await ChatMessage.create({
    conversationId: conversation._id,
    senderId: me,
    recipientId: peer,
    text,
    ...(animated ? { animated: true } : {}),
    ...(animationId ? { animationId } : {}),
    ...(gif ? { gif } : {}),
    ...(sticker ? { sticker } : {}),
    ...(photos ? { photos } : {}),
    ...(clips ? { clips } : {}),
    ...(video ? { video } : {}),
    ...(voice ? { voice } : {}),
    ...(groupShare ? { groupShare } : {}),
    ...(contentShare ? { contentShare } : {}),
    ...(replyTo ? { replyTo } : {}),
  });
  if (replyTo && !clip(row.replyTo?.text, 2000)) {
    row = await ChatMessage.findByIdAndUpdate(
      row._id,
      { $set: { replyTo } },
      { returnDocument: 'after' }
    );
  }
  const item = toClientMessage(row);
  try {
    publishChatMessage(peer, item);
    publishChatMessage(me, item);
  } catch (_err) {
    // Saqlangan xabar qoladi. Ochiq sahifa keyin o‘qib oladi.
  }
  if (!groupShare && !contentShare) queueLinkPreview(row);
  return toLiveMessage(item);
};

module.exports = {
  sendChatMessage,
  loadReply,
};
