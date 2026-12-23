const Post = require('./Post.model');
const UserReaction = require('../models/UserReaction.model');
const { badRequest, notFound } = require('../utils/errors');

const clampCount = (value) => Math.max(0, Number(value) || 0);

const voteWeight = {
  like: { likes: 1, dislikes: 0 },
  dislike: { likes: 0, dislikes: 1 },
  none: { likes: 0, dislikes: 0 },
};

const normalizeVote = (value) =>
  value === 'like' || value === 'dislike' ? value : 'none';

const applyPostVoteCounts = async (postId, previousValue, nextValue) => {
  const id = Number(postId);
  const prev = normalizeVote(previousValue);
  const next = normalizeVote(nextValue);
  if (!Number.isInteger(id) || id <= 0 || prev === next) {
    const post = Number.isInteger(id) ? await Post.findOne({ id }).lean() : null;
    return {
      likes: clampCount(post?.likes),
      dislikes: clampCount(post?.dislikes),
    };
  }

  const likesDelta = voteWeight[next].likes - voteWeight[prev].likes;
  const dislikesDelta = voteWeight[next].dislikes - voteWeight[prev].dislikes;
  const post = await Post.findOne({ id });
  if (!post) {
    throw notFound('Post not found');
  }

  post.likes = clampCount(post.likes) + likesDelta;
  post.dislikes = clampCount(post.dislikes) + dislikesDelta;
  await post.save();

  return {
    likes: clampCount(post.likes),
    dislikes: clampCount(post.dislikes),
  };
};

const attachViewerReactions = async (items, userId) => {
  const withCounts = items.map((item) => ({
    ...item,
    likes: clampCount(item.likes),
    dislikes: clampCount(item.dislikes),
    viewerReaction: null,
  }));

  if (!userId || !withCounts.length) return withCounts;

  const targetIds = withCounts.map((item) => String(item.id));
  const rows = await UserReaction.find({
    userId,
    type: 'post',
    targetId: { $in: targetIds },
  })
    .select('targetId value')
    .lean();

  const byTargetId = new Map(rows.map((row) => [String(row.targetId), row.value]));

  return withCounts.map((item) => ({
    ...item,
    viewerReaction: byTargetId.get(String(item.id)) || null,
  }));
};

const listByChannelId = async (channelId, userId = null) => {
  const items = await Post.find({ channelId })
    .sort({ createdAt: -1, id: -1 })
    .lean({ virtuals: false });

  const publicItems = items.map((item) => {
    const { _id, ...rest } = item;
    return rest;
  });

  return attachViewerReactions(publicItems, userId);
};

const listWindowByChannelId = async (channelId, { offset = 0, limit = 6, userId = null } = {}) => {
  const start = Number(offset);
  const take = Number(limit);
  if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(take) || take < 1 || take > 40) {
    throw badRequest('Invalid posts window');
  }

  const rows = await Post.find({ channelId })
    .sort({ createdAt: -1, id: -1 })
    .skip(start)
    .limit(take + 1)
    .lean({ virtuals: false });

  const hasMore = rows.length > take;
  const pageRows = hasMore ? rows.slice(0, take) : rows;
  const publicItems = pageRows.map((item) => {
    const { _id, ...rest } = item;
    return rest;
  });

  const items = await attachViewerReactions(publicItems, userId);
  return {
    items,
    nextOffset: start + items.length,
    hasMore,
  };
};

const getById = async (id, userId = null) => {
  const item = await Post.findOne({ id: Number(id) }).lean();
  if (!item) {
    throw notFound('Post not found');
  }
  const { _id, ...rest } = item;
  const [withViewer] = await attachViewerReactions([rest], userId);
  return withViewer;
};

const applyPostCommentCountDelta = async (postId, delta) => {
  const id = Number(postId);
  const amount = Number(delta);
  if (!Number.isInteger(id) || id <= 0 || !Number.isFinite(amount) || amount === 0) {
    return null;
  }
  const post = await Post.findOne({ id });
  if (!post) return null;
  post.commentsCount = clampCount(clampCount(post.commentsCount) + amount);
  await post.save();
  return post.commentsCount;
};

module.exports = {
  listByChannelId,
  listWindowByChannelId,
  getById,
  applyPostVoteCounts,
  applyPostCommentCountDelta,
};
