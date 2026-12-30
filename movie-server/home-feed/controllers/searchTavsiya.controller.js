/**
 * Qidiruv modalidagi "Tavsiya etamiz" uchun alohida paged + hydrated endpointlar.
 * GET  /api/home-feed/search-tavsiya
 * POST /api/home-feed/search-tavsiya/guest
 * GET  /api/home-feed/channel/:channelId/search-tavsiya
 * POST /api/home-feed/channel/:channelId/search-tavsiya/guest
 *
 * Mavjud home-feed algoritmini (login va guest) buzmasdan, faqat so'ralgan
 * offset/limit oynasini serverda hydrate qilib qaytaradi.
 *
 * @module home-feed/controllers/searchTavsiya.controller
 */

'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const { badRequest } = require('../../utils/errors');
const { getLoginHomeFeedPage } = require('../services/loginFeed.service');
const { buildGuestHomeFeedPage } = require('../services/guestFeed.service');
const {
  getChannelHomeFeedPage,
  getChannelGuestHomeFeedPage,
} = require('../services/channelFeed.service');

const parsePaging = (source) => {
  const limit = Math.min(40, Math.max(1, parseInt(source?.limit, 10) || 12));
  const offset = Math.max(0, parseInt(source?.offset, 10) || 0);
  const version = source?.version ? String(source.version) : undefined;
  return { offset, limit, version };
};

const readChannelId = (params) => {
  const channelId = String(params?.channelId || '').trim();
  if (!channelId) throw badRequest('channelId majburiy');
  return channelId;
};

const getSearchTavsiyaHandler = asyncHandler(async (req, res) => {
  const { offset, limit, version } = parsePaging(req.query);
  const result = await getLoginHomeFeedPage(req.authUser._id, {
    offset,
    limit,
    version,
    includeGenres: false,
  });
  return sendSuccess(res, { data: result });
});

const postGuestSearchTavsiyaHandler = asyncHandler(async (req, res) => {
  const { offset, limit, version } = parsePaging(req.body);
  const result = await buildGuestHomeFeedPage({
    localHistory: req.body?.localHistory,
    offset,
    limit,
    version,
    includeGenres: false,
  });
  return sendSuccess(res, { data: result });
});

const getChannelSearchTavsiyaHandler = asyncHandler(async (req, res) => {
  const { offset, limit, version } = parsePaging(req.query);
  const result = await getChannelHomeFeedPage({
    channelId: readChannelId(req.params),
    userId: req.authUser._id,
    offset,
    limit,
    version,
  });
  return sendSuccess(res, { data: result });
});

const postChannelGuestSearchTavsiyaHandler = asyncHandler(async (req, res) => {
  const { offset, limit, version } = parsePaging(req.body);
  const result = await getChannelGuestHomeFeedPage({
    channelId: readChannelId(req.params),
    localHistory: req.body?.localHistory,
    offset,
    limit,
    version,
  });
  return sendSuccess(res, { data: result });
});

module.exports = {
  getSearchTavsiyaHandler,
  postGuestSearchTavsiyaHandler,
  getChannelSearchTavsiyaHandler,
  postChannelGuestSearchTavsiyaHandler,
};
