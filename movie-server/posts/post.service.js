const Post = require('./Post.model');
const { notFound } = require('../utils/errors');

const toPublicPost = (doc) => (doc && typeof doc.toJSON === 'function' ? doc.toJSON() : doc);

const listByChannelId = async (channelId) => {
  const items = await Post.find({ channelId })
    .sort({ createdAt: -1, id: -1 })
    .lean({ virtuals: false });

  return items.map((item) => {
    const { _id, ...rest } = item;
    return rest;
  });
};

const getById = async (id) => {
  const item = await Post.findOne({ id: Number(id) });
  if (!item) {
    throw notFound('Post not found');
  }
  return toPublicPost(item);
};

module.exports = {
  listByChannelId,
  getById,
};
