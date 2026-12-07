const mongoose = require('mongoose');
const Group = require('../models/Group.model');
const GroupMessage = require('../models/GroupMessage.model');
const { publishGroupMessage, publishGroupRead } = require('../live');
const { clipsOf, clipList } = require('../../message/clips');
const { badRequest, notFound } = require('../../utils/errors');
const { R2_PUBLIC_URL } = require('../../config/env');

const USER_ID_RE = /^[a-f0-9]{24}$/i;
const TEXT_MAX = 2000;
const ANIMATION_ID_RE = /^[0-9]{1,12}$/;
const LIST_LIMIT = 200;

const asId = (value) => String(value || '').trim();

const requireObjectId = (value, missing) => {
  const id = asId(value);
  if (!USER_ID_RE.test(id) || !mongoose.Types.ObjectId.isValid(id)) {
    throw missing ? notFound(missing) : badRequest('Hisob topilmadi');
  }
  return id;
};

const assertMember = async (userId, groupId) => {
  const me = requireObjectId(userId);
  const id = requireObjectId(groupId, 'Guruh topilmadi');
  const group = await Group.findOne({
    _id: id,
    members: new mongoose.Types.ObjectId(me),
  }).select('_id members').lean();
  if (!group) throw notFound('Guruh topilmadi');
  const members = (group.members || []).map((row) => String(row || '').trim()).filter(Boolean);
  return { me, groupId: id, members };
};

const cleanText = (value, { allowEmpty = false } = {}) => {
  if (typeof value !== 'string') {
    if (allowEmpty) return '';
    throw badRequest('Xabar bo‘sh');
  }
  const text = value.trim();
  if (!text && !allowEmpty) throw badRequest('Xabar bo‘sh');
  if (text.length > TEXT_MAX) throw badRequest('Xabar juda uzun');
  return text;
};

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
  if (/^https?:\/\//i.test(raw)) {
    if (!base || !raw.startsWith(`${base}/`) || raw.includes('?')) return '';
    try {
      const key = decodeURIComponent(raw.slice(base.length + 1));
      if (!key.startsWith('chatGifs/') || key.includes('..') || key.includes('\\') || key.includes('//')) {
        return '';
      }
      const name = key.slice('chatGifs/'.length);
      return gifNameOf(name) ? raw.slice(0, 500) : '';
    } catch {
      return '';
    }
  }
  const name = gifNameOf(raw);
  if (!name) return '';
  if (!base) return name;
  return `${base}/chatGifs/${encodeURIComponent(name)}`.slice(0, 500);
};

const PHOTO_MAX = 10;

const chatPhotoKey = (url, base) => {
  if (!base || !url.startsWith(`${base}/`) || url.includes('?') || url.includes('#')) return '';
  try {
    const key = decodeURIComponent(url.slice(base.length + 1));
    if (!key.startsWith('chatPhotos/') || key.includes('..') || key.includes('\\') || key.includes('//')) {
      return '';
    }
    return key;
  } catch {
    return '';
  }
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

const VIDEO_MAX_SECONDS = 60;

const chatVideoKey = (url, base) => {
  if (!base || !url.startsWith(`${base}/`) || url.includes('?') || url.includes('#')) return '';
  try {
    const key = decodeURIComponent(url.slice(base.length + 1));
    if (!key.startsWith('chatVideos/') || key.includes('..') || key.includes('\\') || key.includes('//')) {
      return '';
    }
    return key;
  } catch {
    return '';
  }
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

const viewerSawOnce = (row, viewerId) => {
  const viewOnce = row?.video?.viewOnce === true;
  if (!viewOnce) return false;
  const viewer = String(viewerId || '').trim().toLowerCase();
  const sender = String(row.senderId || '').trim().toLowerCase();
  if (!viewer || viewer === sender) return false;
  return (row.video.viewedBy || []).some((id) => String(id).trim().toLowerCase() === viewer);
};

const toClientMessage = (row, viewerId = '') => {
  if (viewerSawOnce(row, viewerId)) return null;
  return {
    id: String(row._id || row.id || ''),
    groupId: String(row.groupId || ''),
    senderId: String(row.senderId || ''),
    text: String(row.text || ''),
    animated: row.animated === true || Boolean(row.animationId),
    ...(row.animationId ? { animationId: String(row.animationId) } : {}),
    ...(row.gif ? { gif: String(row.gif) } : {}),
    ...(row.sticker ? { sticker: String(row.sticker) } : {}),
    ...(Array.isArray(row.photos) && row.photos.length ? {
      photos: row.photos.map((item) => String(item || '').trim()).filter(Boolean),
    } : {}),
    ...(clipList(row).length ? { clips: clipList(row) } : {}),
    ...(row.voice?.duration ? {
      voice: {
        duration: Number(row.voice.duration),
        ...(row.voice.url ? { url: String(row.voice.url) } : {}),
      },
    } : {}),
    ...(row.video?.url ? {
      video: {
        url: String(row.video.url),
        duration: Number(row.video.duration) || 0,
        start: Number(row.video.start) || 0,
        viewOnce: row.video.viewOnce === true,
        ...(row.video.poster ? { poster: String(row.video.poster) } : {}),
      },
    } : {}),
    createdAt: row.createdAt || null,
    reads: (Array.isArray(row.reads) ? row.reads : [])
      .map((entry) => ({
        userId: String(entry?.userId || ''),
        at: entry?.at || null,
      }))
      .filter((entry) => entry.userId)
      .sort((left, right) => new Date(left.at || 0) - new Date(right.at || 0)),
  };
};

const markGroupRead = async (me, groupId) => {
  const meOid = new mongoose.Types.ObjectId(me);
  const now = new Date();
  const updated = await Group.updateOne(
    { _id: groupId, members: meOid, 'reads.userId': meOid },
    { $set: { 'reads.$.at': now } }
  );
  if (updated.matchedCount) return;
  await Group.updateOne(
    { _id: groupId, members: meOid },
    { $push: { reads: { userId: meOid, at: now } } }
  );
};

const listGroupMessages = async (userId, groupId) => {
  const { me, groupId: id, members } = await assertMember(userId, groupId);
  const rows = await GroupMessage.find({ groupId: id })
    .sort({ createdAt: -1 })
    .limit(LIST_LIMIT)
    .lean();
  await markGroupRead(me, id);
  const meOid = new mongoose.Types.ObjectId(me);
  const now = new Date();
  const marked = await GroupMessage.updateMany(
    { groupId: id, senderId: { $ne: meOid }, 'reads.userId': { $ne: meOid } },
    { $push: { reads: { userId: meOid, at: now } } }
  );
  if (marked.modifiedCount) {
    try {
      publishGroupRead(members, { groupId: id, userId: me, at: now.toISOString() });
    } catch (_err) {
      /* O‘qilgan holat keyin yangilanadi. */
    }
  }
  return rows.reverse().map((row) => toClientMessage(row, me)).filter(Boolean);
};

const sendGroupMessage = async (userId, groupId, payload = {}) => {
  const { me, groupId: id, members } = await assertMember(userId, groupId);
  const clips = clipsOf(payload.clips);
  const photos = clips ? null : photosOf(payload.photos);
  const video = clips || photos ? null : videoOf(payload.video);
  const wantAnim = String(payload.animationId || '').trim() !== '';
  const wantGif = String(payload.gif || '').trim() !== '';
  const wantSticker = String(payload.sticker || '').trim() !== '';
  const animationId = clips || photos || video ? '' : animationIdOf(payload.animationId);
  if (wantAnim && !clips && !photos && !video && !animationId) {
    throw badRequest('Animatsiya noto‘g‘ri');
  }
  const gif = clips || photos || video || animationId ? '' : gifOf(payload.gif);
  if (wantGif && !clips && !photos && !video && !animationId && !gif) {
    throw badRequest('GIF noto‘g‘ri');
  }
  const sticker = clips || photos || video || animationId || gif ? '' : stickerOf(payload.sticker);
  if (wantSticker && !clips && !photos && !video && !animationId && !gif && !sticker) {
    throw badRequest('Stiker noto‘g‘ri');
  }
  const hasMedia = Boolean(clips || photos || video || animationId || gif || sticker);
  const text = hasMedia
    ? cleanText(payload.text || '', { allowEmpty: true })
    : cleanText(payload.text);
  const animated = Boolean(animationId)
    || (payload.animated === true && text.length <= 32 && !/\p{L}/u.test(text));

  const row = await GroupMessage.create({
    groupId: id,
    senderId: me,
    text,
    ...(animated ? { animated: true } : {}),
    ...(animationId ? { animationId } : {}),
    ...(gif ? { gif } : {}),
    ...(sticker ? { sticker } : {}),
    ...(photos ? { photos } : {}),
    ...(clips ? { clips } : {}),
    ...(video ? { video } : {}),
  });

  await Group.updateOne({ _id: id }, { $set: { updatedAt: new Date() } });
  const item = toClientMessage(row, '');
  if (item) {
    try {
      publishGroupMessage(members, item);
    } catch (_err) {
      /* Saqlangan xabar qoladi. Ochiq sahifa keyin o‘qib oladi. */
    }
  }
  return item;
};

const viewGroupVideo = async (userId, groupId, messageId) => {
  const { me, groupId: gid } = await assertMember(userId, groupId);
  const id = requireObjectId(messageId, 'Xabar topilmadi');
  const row = await GroupMessage.findOne({
    _id: id,
    groupId: gid,
    'video.viewOnce': true,
  }).select('senderId video').lean();
  if (!row?.video?.url) throw notFound('Xabar topilmadi');
  if (String(row.senderId).trim().toLowerCase() === me) throw notFound('Xabar topilmadi');
  await GroupMessage.updateOne(
    { _id: id, groupId: gid },
    { $addToSet: { 'video.viewedBy': new mongoose.Types.ObjectId(me) } }
  );
  return { id: String(row._id) };
};

module.exports = {
  assertMember,
  toClientMessage,
  listGroupMessages,
  sendGroupMessage,
  viewGroupVideo,
};
