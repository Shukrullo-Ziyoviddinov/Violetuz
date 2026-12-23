'use strict';

const Post = require('../../../posts/Post.model');
const Channel = require('../../../models/Channel.model');
const { badRequest, notFound } = require('../../../utils/errors');

const POST_SELECT = 'id channelId text media likes dislikes commentsCount views createdAt';
const CHANNEL_SELECT = 'id name username avatar';

const locOf = (value, max) => ({
  uz: String(value?.uz || '').trim().slice(0, max),
  ru: String(value?.ru || '').trim().slice(0, max),
});

const locStr = (value, max) => {
  const text = String(value || '').trim().slice(0, max);
  return { uz: text, ru: text };
};

const snapshotPost = (post, channel = null) => {
  const id = String(post?.id || '').trim();
  const channelId = String(post?.channelId || channel?.id || '').trim();
  if (!id || !channelId) return null;
  const channelName = String(channel?.name || '').trim().slice(0, 120);
  const channelAvatar = String(channel?.avatar || '').trim().slice(0, 500);
  const channelUsername = String(channel?.username || '').trim().slice(0, 80);
  const text = locOf(post?.text, 2000);
  const shortTitle = locOf(post?.text, 160);
  const title = shortTitle.uz || shortTitle.ru
    ? shortTitle
    : { uz: channelName || 'Post', ru: channelName || 'Пост' };

  const media = (Array.isArray(post?.media) ? post.media : [])
    .filter((item) => item?.url && (item.type === 'image' || item.type === 'video'))
    .map((item) => ({
      type: item.type,
      url: String(item.url || '').trim().slice(0, 500),
      thumbnail: String(item.thumbnail || '').trim().slice(0, 500),
      durationSec: item.durationSec == null ? null : Number(item.durationSec),
    }));

  const covers = [];
  const seen = new Set();
  for (const item of media) {
    const preview = item.type === 'video' ? item.thumbnail : item.url;
    if (!preview || seen.has(preview)) continue;
    seen.add(preview);
    covers.push(preview);
    if (covers.length >= 4) break;
  }

  return {
    kind: 'post',
    id,
    path: `/channel/${encodeURIComponent(channelId)}?post=${encodeURIComponent(id)}`.slice(0, 180),
    title,
    poster: locStr(covers[0] || '', 500),
    meta: locStr(channelName, 160),
    covers,
    post: {
      id: Number(post.id),
      channelId,
      text,
      media,
      createdAt: post.createdAt || null,
      likes: Math.max(0, Number(post.likes) || 0),
      dislikes: Math.max(0, Number(post.dislikes) || 0),
      commentsCount: Math.max(0, Number(post.commentsCount) || 0),
      views: Math.max(0, Number(post.views) || 0),
      channel: {
        id: channelId,
        name: channelName,
        username: channelUsername,
        avatar: channelAvatar,
      },
    },
  };
};

const resolvePostShare = async (raw) => {
  const numericId = Number(raw?.id);
  if (!Number.isInteger(numericId) || numericId <= 0) throw badRequest('Post noto‘g‘ri');
  const post = await Post.findOne({ id: numericId }).select(POST_SELECT).lean();
  if (!post) throw notFound('Post topilmadi');
  const channel = post.channelId
    ? await Channel.findOne({ id: post.channelId }).select(CHANNEL_SELECT).lean()
    : null;
  const card = snapshotPost(post, channel);
  if (!card) throw badRequest('Post yuborilmaydi');
  return card;
};

module.exports = {
  POST_SELECT,
  CHANNEL_SELECT,
  snapshotPost,
  resolvePostShare,
};
