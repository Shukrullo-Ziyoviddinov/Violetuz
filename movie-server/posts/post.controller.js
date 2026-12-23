const postService = require('./post.service');
const { sendSuccess } = require('../utils/response');
const { badRequest } = require('../utils/errors');

const viewerId = (req) => req.authUser?._id || null;

const listPosts = async (req, res) => {
  const channelId = String(req.query.channelId || '').trim();
  if (!channelId) {
    throw badRequest('channelId is required');
  }

  if (req.query.offset != null) {
    const data = await postService.listWindowByChannelId(channelId, {
      offset: req.query.offset,
      limit: req.query.limit ?? 6,
      userId: viewerId(req),
    });
    sendSuccess(res, { data });
    return;
  }

  const items = await postService.listByChannelId(channelId, viewerId(req));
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

  const item = await postService.getById(id, viewerId(req));
  sendSuccess(res, { data: item });
};

module.exports = {
  listPosts,
  getPostById,
};
