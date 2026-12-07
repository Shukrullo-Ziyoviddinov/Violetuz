const mongoose = require('mongoose');
const Group = require('../models/Group.model');
const GroupMessage = require('../models/GroupMessage.model');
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
  }).select('_id').lean();
  if (!group) throw notFound('Guruh topilmadi');
  return { me, groupId: id };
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

const toClientMessage = (row) => ({
  id: String(row._id || row.id || ''),
  groupId: String(row.groupId || ''),
  senderId: String(row.senderId || ''),
  text: String(row.text || ''),
  animated: row.animated === true || Boolean(row.animationId),
  ...(row.animationId ? { animationId: String(row.animationId) } : {}),
  ...(row.gif ? { gif: String(row.gif) } : {}),
  ...(row.sticker ? { sticker: String(row.sticker) } : {}),
  ...(row.voice?.duration ? {
    voice: {
      duration: Number(row.voice.duration),
      ...(row.voice.url ? { url: String(row.voice.url) } : {}),
    },
  } : {}),
  createdAt: row.createdAt || null,
});

const listGroupMessages = async (userId, groupId) => {
  const { groupId: id } = await assertMember(userId, groupId);
  const rows = await GroupMessage.find({ groupId: id })
    .sort({ createdAt: -1 })
    .limit(LIST_LIMIT)
    .lean();
  return rows.reverse().map(toClientMessage);
};

const sendGroupMessage = async (userId, groupId, payload = {}) => {
  const { me, groupId: id } = await assertMember(userId, groupId);
  const animationId = animationIdOf(payload.animationId);
  const gif = animationId ? '' : gifOf(payload.gif);
  const sticker = animationId || gif ? '' : stickerOf(payload.sticker);
  const hasMedia = Boolean(animationId || gif || sticker);
  const text = hasMedia
    ? cleanText(payload.text || '', { allowEmpty: true })
    : cleanText(payload.text);
  const animated = Boolean(animationId) || (payload.animated === true && text.length <= 32);

  const row = await GroupMessage.create({
    groupId: id,
    senderId: me,
    text,
    ...(animated ? { animated: true } : {}),
    ...(animationId ? { animationId } : {}),
    ...(gif ? { gif } : {}),
    ...(sticker ? { sticker } : {}),
  });

  await Group.updateOne({ _id: id }, { $set: { updatedAt: new Date() } });
  return toClientMessage(row);
};

module.exports = {
  assertMember,
  toClientMessage,
  listGroupMessages,
  sendGroupMessage,
};
