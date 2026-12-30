/**
 * Qidiruv modalidagi Musiqa -> "Siz uchun tavsiyalar" uchun alohida paged + hydrated endpointlar.
 * GET  /api/music-home-feed/search-for-you
 * POST /api/music-home-feed/search-for-you/guest
 *
 * Mavjud music-home-feed algoritmini (login va guest) buzmasdan, faqat so'ralgan
 * offset/limit oynasini serverda hydrate qilib qaytaradi.
 *
 * @module music-home-feed/controllers/searchForYou.controller
 */

'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const {
  readPaginationParams,
  paginateArray,
} = require('../../utils/paginateFeed');
const { getLoginMusicFeed } = require('../services/loginFeed.service');
const { buildGuestMusicFeed } = require('../services/guestFeed.service');
const { hydrateMusicWindowRows } = require('../../utils/hydrateMusicWindow');

const DEFAULT_LIMIT = 10;

const getSearchForYouHandler = asyncHandler(async (req, res) => {
  const { offset, limit, version } = readPaginationParams(req.query, {}, DEFAULT_LIMIT);
  const result = await getLoginMusicFeed(req.authUser._id);
  const page = paginateArray(result.tracks, { offset, limit, version });
  const hydrated = await hydrateMusicWindowRows(page.items, 'music');
  return sendSuccess(res, {
    data: {
      ...page,
      items: hydrated.items,
      artists: hydrated.artists,
      source: result.source,
    },
  });
});

const postGuestSearchForYouHandler = asyncHandler(async (req, res) => {
  const { offset, limit, version } = readPaginationParams(req.query, req.body, DEFAULT_LIMIT);
  const result = await buildGuestMusicFeed({
    localHistory: req.body?.localHistory,
  });
  const page = paginateArray(result.tracks, { offset, limit, version });
  const hydrated = await hydrateMusicWindowRows(page.items, 'music');
  return sendSuccess(res, {
    data: {
      ...page,
      items: hydrated.items,
      artists: hydrated.artists,
      source: result.source,
    },
  });
});

module.exports = {
  getSearchForYouHandler,
  postGuestSearchForYouHandler,
};
