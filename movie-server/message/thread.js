'use strict';

const mongoose = require('mongoose');
const User = require('../models/User.model');
const Channel = require('../models/Channel.model');
const { ChatConversation, ChatMessage } = require('./models');
const { R2_PUBLIC_URL } = require('../config/env');
const { badRequest, notFound } = require('../utils/errors');
const { clipList } = require('./clips');
const { toClientLink } = require('./link/parse');
const { toClientGroupShare } = require('../groups/services/group.shareCard');
const { toClientContentShare, contentSharePreview, contentSharePoster, contentSharePinKind, contentSharePinText, paintMovieReply } = require('./contentShare');
const { hydrateContentShares } = require('./contentShare/hydrate');
const { publishRead } = require('./live');
const { blockRelation, blockMapFor } = require('./block');

const publicCdn = () => String(R2_PUBLIC_URL || '').replace(/\/+$/, '');

const USER_ID_RE = /^[a-f0-9]{24}$/i;
const CHANNEL_ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/i;
const TEXT_MAX = 2000;

const normalizeId = (value) => String(value || '').trim().toLowerCase();

const isUserId = (value) => USER_ID_RE.test(normalizeId(value))
  && mongoose.Types.ObjectId.isValid(normalizeId(value));

const isChannelId = (value) => {
  const id = normalizeId(value);
  return CHANNEL_ID_RE.test(id) && !isUserId(id);
};

const isPeerId = (value) => isUserId(value) || isChannelId(value);

const asUserKeys = (value) => {
  const id = normalizeId(value);
  if (!isUserId(id)) return [id];
  return [id, new mongoose.Types.ObjectId(id)];
};

const pairKeyFor = (leftId, rightId) => [normalizeId(leftId), normalizeId(rightId)].sort().join(':');

const toPublicPeer = (user, options = {}) => {
  const hideAvatar = options.hideAvatar === true;
  const kind = user?.peerKind === 'channel' ? 'channel' : 'user';
  const id = kind === 'channel'
    ? String(user.id || user._id || '')
    : String(user._id || user.id || '');
  return {
    id,
    name: String(user.name || '').trim(),
    username: String(user.username || '').trim(),
    avatar: hideAvatar ? '' : String(user.avatar || '').trim(),
    kind,
    ...(hideAvatar ? { hideAvatar: true } : {}),
  };
};

const replyVideoOf = (value) => {
  const url = String(value?.video?.url || '').trim();
  const poster = String(value?.video?.poster || value?.video?.still || '').trim();
  if (!url && !poster) return {};
  return {
    video: {
      ...(url ? {
        url,
        duration: Number(value.video.duration) || 0,
        start: Number(value.video.start) || 0,
      } : {}),
      ...(poster ? { poster } : {}),
    },
  };
};

const toReply = (value) => {
  const text = String(value?.text || '').trim();
  if (!text) return null;
  const clips = clipList(value);
  const photo = String(value.photo || '').trim();
  return {
    id: String(value.messageId || value.id || ''),
    senderId: String(value.senderId || ''),
    text,
    ...(value.animated || value.animationId ? { animated: true } : {}),
    ...(value.animationId ? { animationId: String(value.animationId) } : {}),
    ...(value.gif ? { gif: String(value.gif) } : {}),
    ...(value.sticker ? { sticker: String(value.sticker) } : {}),
    ...(photo ? { photo } : {}),
    ...replyVideoOf(value),
    ...(clips.length ? { clips } : {}),
  };
};

const photoList = (row) => (Array.isArray(row?.photos) ? row.photos : [])
  .map((item) => String(item?.url || item || '').trim())
  .filter(Boolean);

const toClientMessage = (row) => ({
  id: String(row._id || row.id || ''),
  conversationId: String(row.conversationId || ''),
  senderId: String(row.senderId || ''),
  recipientId: String(row.recipientId || ''),
  text: String(row.text || ''),
  animated: row.animated === true || Boolean(row.animationId),
  ...(row.animationId ? { animationId: String(row.animationId) } : {}),
  ...(row.gif ? { gif: String(row.gif) } : {}),
  ...(row.sticker ? { sticker: String(row.sticker) } : {}),
  ...(photoList(row).length ? { photos: photoList(row) } : {}),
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
  readAt: row.readAt || null,
  ...(toClientLink(row.link) ? { link: toClientLink(row.link) } : {}),
  ...(toClientGroupShare(row) ? { groupShare: toClientGroupShare(row) } : {}),
  ...(toClientContentShare(row) ? { contentShare: toClientContentShare(row) } : {}),
  replyTo: toReply(row.replyTo),
  reactions: (row.reactions || []).map((item) => ({
    userId: String(item.userId || ''),
    emoji: String(item.emoji || ''),
    ...(item.emojiId ? { emojiId: String(item.emojiId) } : {}),
    at: item.at || null,
  })).filter((item) => item.userId && item.emoji),
});

const loadPeer = async (peerId) => {
  const id = String(peerId || '').trim();
  const slug = normalizeId(id);
  if (isUserId(id)) {
    const user = await User.findById(id).select('name username avatar').lean();
    if (user) return { ...user, peerKind: 'user' };
  }
  if (!isChannelId(slug)) throw notFound('Foydalanuvchi topilmadi');
  const channel = await Channel.findOne({
    $or: [{ id: slug }, { usernameNormalized: slug }],
  }).select('id name username avatar').lean();
  if (!channel) throw notFound('Foydalanuvchi topilmadi');
  return {
    _id: channel.id,
    id: channel.id,
    name: channel.name,
    username: channel.username,
    avatar: channel.avatar,
    peerKind: 'channel',
  };
};

const findConversation = (meId, peerId) => ChatConversation.findOne({
  pairKey: pairKeyFor(meId, peerId),
}).lean();

const revealConversation = async (conversationId, userId) => {
  const id = normalizeId(userId);
  if (!conversationId || !isUserId(id)) return;
  await ChatConversation.updateOne(
    { _id: conversationId },
    { $pull: { hiddenFor: new mongoose.Types.ObjectId(id) } }
  );
};

const ensureConversation = async (meId, peerId) => {
  const pairKey = pairKeyFor(meId, peerId);
  const existing = await ChatConversation.findOne({ pairKey }).lean();
  if (existing) {
    await ChatConversation.updateOne(
      { _id: existing._id },
      { $pull: { hiddenFor: { $in: [meId, peerId].filter(isUserId).flatMap(asUserKeys) } } }
    );
    return existing;
  }
  try {
    const memberOf = (value) => {
      const id = normalizeId(value);
      return isUserId(id) ? new mongoose.Types.ObjectId(id) : id;
    };
    const created = await ChatConversation.create({
      pairKey,
      members: [memberOf(meId), memberOf(peerId)],
    });
    return created.toObject();
  } catch (err) {
    if (err?.code !== 11000) throw err;
    const again = await ChatConversation.findOne({ pairKey }).lean();
    if (!again) throw err;
    await ChatConversation.updateOne(
      { _id: again._id },
      { $pull: { hiddenFor: { $in: [meId, peerId].filter(isUserId).flatMap(asUserKeys) } } }
    );
    return again;
  }
};

const listMessages = async (conversationId, meId) => {
  if (!conversationId) return [];
  const rows = await ChatMessage.find({
    conversationId,
    hiddenFor: { $nin: asUserKeys(meId) },
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(50)
    .select('conversationId senderId recipientId text animated animationId gif sticker photos clips video voice link groupShare contentShare createdAt readAt replyTo reactions')
    .lean();
  const replyIds = [...new Set(rows
    .map((row) => String(row.replyTo?.messageId || '').trim())
    .filter((id) => isUserId(id)))];
  if (replyIds.length) {
    const alive = await ChatMessage.find({ _id: { $in: replyIds } }).select('_id contentShare').lean();
    const aliveIds = new Set(alive.map((row) => String(row._id).toLowerCase()));
    const missing = replyIds.filter((id) => !aliveIds.has(id.toLowerCase()));
    if (missing.length) {
      await ChatMessage.updateMany(
        { conversationId, 'replyTo.messageId': { $in: missing } },
        { $unset: { replyTo: 1 } }
      );
      rows.forEach((row) => {
        const quotedId = String(row.replyTo?.messageId || '').trim().toLowerCase();
        if (quotedId && !aliveIds.has(quotedId)) row.replyTo = undefined;
      });
    }
    const sources = new Map(alive.map((row) => [String(row._id).toLowerCase(), row]));
    rows.forEach((row) => {
      const quotedId = String(row.replyTo?.messageId || '').trim().toLowerCase();
      if (!quotedId || !row.replyTo) return;
      row.replyTo = paintMovieReply(row.replyTo, sources.get(quotedId));
    });
  }
  return hydrateContentShares(rows.reverse().map(toClientMessage));
};

const markThreadRead = async (meId, conversationId) => {
  if (!conversationId) return null;
  const readAt = new Date();
  const result = await ChatMessage.updateMany(
    { conversationId, recipientId: { $in: asUserKeys(meId) }, readAt: null },
    { $set: { readAt } }
  );
  if (!result?.modifiedCount) return null;
  return readAt;
};

const pinMoment = (row, meId) => {
  const me = normalizeId(meId);
  const hit = (row.pinnedFor || []).find((item) => normalizeId(item?.userId) === me);
  return hit?.at || null;
};

const firstFilled = (list, pick) => (Array.isArray(list) ? list : [])
  .map((item) => String(pick(item) || '').trim())
  .find(Boolean) || '';

const pinPreview = (row) => firstFilled(row?.photos, (item) => item?.url || item)
  || firstFilled(row?.clips, (item) => item?.poster)
  || String(row?.video?.poster || '').trim()
  || contentSharePoster(row?.contentShare)
  || String(row?.groupShare?.avatar || '').trim();

const pinKind = (row) => {
  if (firstFilled(row?.photos, (item) => item?.url || item)) return 'photo';
  if (firstFilled(row?.clips, (item) => item?.poster)) return 'video';
  if (String(row?.video?.poster || row?.video?.url || '').trim()) return 'note';
  if (row?.voice?.duration) return 'voice';
  if (row?.gif) return 'gif';
  if (row?.sticker) return 'sticker';
  if (row?.animationId) return 'anim';
  if (contentSharePinKind(row?.contentShare)) return contentSharePinKind(row.contentShare);
  if (row?.groupShare?.name || row?.groupShare?.slug) return 'group';
  return 'text';
};

const pinText = (row) => {
  const kind = pinKind(row);
  if (kind === 'voice') return 'Ovozli xabar';
  if (kind === 'photo') return 'Rasm';
  if (kind === 'video') return 'Video';
  if (kind === 'note') return 'Video xabar';
  if (kind === 'gif') return 'GIF';
  if (kind === 'sticker') return 'Stiker';
  if (kind === 'anim') return 'Animatsiya';
  if (kind === 'group') return 'Guruh';
  if (kind === 'movie' || kind === 'clip' || kind === 'concert' || kind === 'music' || kind === 'album' || kind === 'musicMix' || kind === 'clipMix') {
    return contentSharePinText(row?.contentShare)
      || (kind === 'musicMix' || kind === 'clipMix' ? 'Mix' : kind === 'album' ? 'Albom' : kind === 'music' ? 'Musiqa' : kind === 'concert' ? 'Konsert' : kind === 'clip' ? 'Klip' : 'Kino');
  }
  return contentSharePreview(row?.contentShare) || String(row?.groupShare?.name || row?.text || '');
};

const toPin = (row, meId) => ({
  id: String(row._id),
  kind: pinKind(row),
  text: pinText(row),
  animated: row.animated === true || Boolean(row.animationId),
  ...(row.animationId ? { animationId: String(row.animationId) } : {}),
  ...(row.gif ? { gif: String(row.gif) } : {}),
  ...(row.sticker ? { sticker: String(row.sticker) } : {}),
  ...(pinPreview(row) ? { media: pinPreview(row) } : {}),
  at: pinMoment(row, meId),
});

const listPins = async (conversationId, meId) => {
  if (!conversationId) return [];
  const rows = await ChatMessage.find({
    conversationId,
    hiddenFor: { $nin: asUserKeys(meId) },
    'pinnedFor.userId': { $in: asUserKeys(meId) },
  }).select('text voice photos clips video animated animationId gif sticker groupShare contentShare pinnedFor').lean();
  return rows
    .map((row) => toPin(row, meId))
    .filter((item) => item.at)
    .sort((left, right) => new Date(right.at) - new Date(left.at));
};

const openThread = async (meId, peerId) => {
  const me = normalizeId(meId);
  const peer = normalizeId(peerId);
  if (!isUserId(me)) throw badRequest('Hisob topilmadi');
  if (!isPeerId(peer)) throw notFound('Foydalanuvchi topilmadi');
  if (me === peer) throw badRequest('O‘zingiz bilan suhbat ochilmaydi');
  const [person, { blockedByMe, blockedMe }, conversation] = await Promise.all([
    loadPeer(peer),
    blockRelation(me, peer),
    findConversation(me, peer),
  ]);
  const hidden = (conversation?.hiddenFor || []).some((id) => normalizeId(id) === me);
  if (hidden) {
    return {
      peer: toPublicPeer(person, { hideAvatar: blockedMe }),
      messages: [],
      pins: [],
      cdn: publicCdn(),
      blockedByMe,
      blockedMe,
    };
  }
  const [messages, pins] = await Promise.all([
    listMessages(conversation?._id, me),
    listPins(conversation?._id, me),
  ]);
  const seen = new Set(messages.map((item) => item.id));
  const missing = pins.filter((item) => !seen.has(item.id)).map((item) => item.id);
  if (missing.length) {
    const extra = await ChatMessage.find({
      _id: { $in: missing },
      hiddenFor: { $nin: asUserKeys(me) },
    }).select('conversationId senderId recipientId text animated animationId gif sticker photos clips video voice link groupShare contentShare createdAt readAt replyTo reactions').lean();
    messages.push(...await hydrateContentShares(extra.map(toClientMessage)));
  }
  const readAt = await markThreadRead(me, conversation?._id);
  if (readAt) publishRead(peer, { userId: me, readAt });
  return {
    peer: toPublicPeer(person, { hideAvatar: blockedMe }),
    messages,
    pins,
    cdn: publicCdn(),
    blockedByMe,
    blockedMe,
  };
};

const inboxPreviewText = (last) => String(
  last?.sticker
    ? 'Stiker'
    : last?.gif
      ? 'GIF'
      : last?.groupShare?.name
        ? last.groupShare.name
        : contentSharePreview(last?.contentShare)
          || last?.text
          || (last?.voice?.duration ? 'Ovozli xabar' : last?.photos?.length ? 'Rasm' : last?.clips?.length ? 'Video' : last?.video?.url ? 'Video xabar' : '')
);

const toInboxCard = (conversation, peer, last, unread, meId, flags = {}) => ({
  id: String(conversation._id),
  peer: toPublicPeer(peer, { hideAvatar: flags.hideAvatar === true }),
  text: inboxPreviewText(last),
  createdAt: last?.createdAt || null,
  unread: Number(unread) || 0,
  pinned: (conversation.pinnedFor || []).some((id) => normalizeId(id) === meId),
  blockedByMe: flags.blockedByMe === true,
  lastMine: Boolean(last?.senderId) && normalizeId(last.senderId) === meId,
  readAt: last?.readAt || null,
});

const listInbox = async (meId) => {
  const me = normalizeId(meId);
  if (!isUserId(me)) throw badRequest('Hisob topilmadi');
  const meOid = new mongoose.Types.ObjectId(me);
  const conversations = await ChatConversation.find({
    $or: [{ members: meOid }, { members: me }],
  }).lean();
  const { blockedByMe, blockedMe } = await blockMapFor(me);
  const visible = [];
  for (const conversation of conversations) {
    const peerId = (conversation.members || [])
      .map((id) => normalizeId(id))
      .find((id) => id && id !== me);
    if (!peerId) continue;
    const hidden = (conversation.hiddenFor || []).some((id) => normalizeId(id) === me);
    if (hidden) continue;
    visible.push({ conversation, peerId });
  }
  if (!visible.length) return [];

  const peerOids = visible
    .map((row) => row.peerId)
    .filter((id) => isUserId(id))
    .map((id) => new mongoose.Types.ObjectId(id));
  const channelIds = visible.map((row) => row.peerId).filter((id) => isChannelId(id));
  const convIds = visible.map((row) => row.conversation._id);
  const [people, channels, lastRows, unreadRows] = await Promise.all([
    peerOids.length
      ? User.find({ _id: { $in: peerOids } }).select('name username avatar').lean()
      : Promise.resolve([]),
    channelIds.length
      ? Channel.find({ id: { $in: channelIds } }).select('id name username avatar').lean()
      : Promise.resolve([]),
    ChatConversation.aggregate([
      { $match: { _id: { $in: convIds } } },
      {
        $lookup: {
          from: 'chat_messages',
          let: { cid: '$_id' },
          pipeline: [
            { $match: { $expr: { $eq: ['$conversationId', '$$cid'] } } },
            { $match: { hiddenFor: { $nin: [meOid] } } },
            { $sort: { createdAt: -1, _id: -1 } },
            { $limit: 1 },
            { $project: { text: 1, voice: 1, photos: 1, clips: 1, gif: 1, sticker: 1, video: 1, groupShare: 1, contentShare: 1, createdAt: 1, senderId: 1, readAt: 1 } },
          ],
          as: 'last',
        },
      },
    ]),
    ChatMessage.aggregate([
      {
        $match: {
          conversationId: { $in: convIds },
          recipientId: { $in: [meOid, me] },
          readAt: null,
          hiddenFor: { $nin: [meOid] },
        },
      },
      { $group: { _id: '$conversationId', count: { $sum: 1 } } },
    ]),
  ]);

  const personById = new Map([
    ...people.map((user) => [normalizeId(user._id), { ...user, peerKind: 'user' }]),
    ...channels.map((channel) => [normalizeId(channel.id), {
      _id: channel.id,
      id: channel.id,
      name: channel.name,
      username: channel.username,
      avatar: channel.avatar,
      peerKind: 'channel',
    }]),
  ]);
  const lastByConv = new Map(lastRows.map((row) => [String(row._id), row.last?.[0]]));
  const unreadByConv = new Map(unreadRows.map((row) => [String(row._id), row.count]));
  const cards = [];
  for (const { conversation, peerId } of visible) {
    const person = personById.get(peerId);
    if (!person) continue;
    const convKey = String(conversation._id);
    cards.push(toInboxCard(
      conversation,
      person,
      lastByConv.get(convKey),
      unreadByConv.get(convKey) || 0,
      me,
      {
        hideAvatar: blockedMe.has(peerId),
        blockedByMe: blockedByMe.has(peerId),
      }
    ));
  }
  cards.sort((left, right) => {
    const pin = Number(Boolean(right.pinned)) - Number(Boolean(left.pinned));
    if (pin) return pin;
    return new Date(right.createdAt || 0) - new Date(left.createdAt || 0);
  });
  return cards;
};

const pinInboxThread = async (meId, peerId, pinned) => {
  const me = normalizeId(meId);
  const peer = normalizeId(peerId);
  if (!isUserId(me)) throw badRequest('Hisob topilmadi');
  if (!isPeerId(peer) || me === peer) throw badRequest('Suhbat topilmadi');
  const conversation = await findConversation(me, peer);
  if (!conversation) throw badRequest('Suhbat topilmadi');
  const oid = new mongoose.Types.ObjectId(me);
  if (pinned) {
    await ChatConversation.updateOne({ _id: conversation._id }, { $addToSet: { pinnedFor: oid } });
  } else {
    await ChatConversation.updateOne({ _id: conversation._id }, { $pull: { pinnedFor: oid } });
  }
  return { pinned: pinned === true };
};

const cleanText = (value) => {
  if (typeof value !== 'string') throw badRequest('Xabar bo‘sh');
  const text = value.trim();
  if (!text) throw badRequest('Xabar bo‘sh');
  if (text.length > TEXT_MAX) throw badRequest('Xabar juda uzun');
  return text;
};

module.exports = {
  isUserId,
  isChannelId,
  isPeerId,
  pairKeyFor,
  toPublicPeer,
  toClientMessage,
  loadPeer,
  findConversation,
  ensureConversation,
  revealConversation,
  listMessages,
  markThreadRead,
  openThread,
  toInboxCard,
  listInbox,
  pinInboxThread,
  inboxPreviewText,
  cleanText,
  toReply,
  pinPreview,
  pinKind,
  pinText,
};
