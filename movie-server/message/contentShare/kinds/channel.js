'use strict';

const Channel = require('../../../models/Channel.model');
const { badRequest, notFound } = require('../../../utils/errors');

const CHANNEL_SHARE_SELECT = 'id name username avatar subscribers';

const locStr = (value, max) => {
  const text = String(value || '').trim().slice(0, max);
  return { uz: text, ru: text };
};

const snapshotChannel = (channel) => {
  const id = String(channel?.id || '').trim();
  const name = String(channel?.name || '').trim().slice(0, 160);
  if (!id || !name) return null;
  const avatar = String(channel?.avatar || '').trim().slice(0, 500);
  const username = String(channel?.username || '').trim().slice(0, 160);
  const count = Math.max(0, Number(channel?.subscribers) || 0);
  return {
    kind: 'channel',
    id,
    path: `/channel/${encodeURIComponent(id)}`.slice(0, 180),
    title: locStr(name, 160),
    poster: locStr(avatar, 500),
    meta: locStr(username, 160),
    count,
  };
};

const resolveChannelShare = async (raw) => {
  const channelId = String(raw?.id || '').trim();
  if (!channelId || channelId.length > 64) throw badRequest('Kanal noto‘g‘ri');
  const channel = await Channel.findOne({ id: channelId }).select(CHANNEL_SHARE_SELECT).lean();
  if (!channel) throw notFound('Kanal topilmadi');
  const card = snapshotChannel(channel);
  if (!card) throw badRequest('Kanal yuborilmaydi');
  return card;
};

module.exports = {
  CHANNEL_SHARE_SELECT,
  snapshotChannel,
  resolveChannelShare,
};
