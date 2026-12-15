const postService = require('./post.service');
const { sendSuccess } = require('../utils/response');
const { badRequest } = require('../utils/errors');

const listPosts = async (req, res) => {
  const channelId = String(req.query.channelId || '').trim();
  if (!channelId) {
    throw badRequest('channelId is required');
  }

  const items = await postService.listByChannelId(channelId);
  sendSuccess(res, {
    count: items.length,
    data: items,
  });
};

const getPostById = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw badRequest('Invalid post id');
  }

  const item = await postService.getById(id);
  sendSuccess(res, { data: item });
};

module.exports = {
  listPosts,
  getPostById,
};
