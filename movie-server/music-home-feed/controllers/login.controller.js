/**
 * GET /api/music-home-feed
 * userId cookie sessiyadan. Query dagi userId o'qilmaydi.
 *
 * @module music-home-feed/controllers/login.controller
 */

'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const {
  hasPaginationParams,
  readPaginationParams,
  paginateArray,
} = require('../../utils/paginateFeed');
const { getLoginMusicFeed } = require('../services/loginFeed.service');
const { hydrateMusicWindowRows } = require('../../utils/hydrateMusicWindow');

const getLoginMusicFeedHandler = asyncHandler(async (req, res) => {
  const result = await getLoginMusicFeed(req.authUser._id);
  if (hasPaginationParams(req.query)) {
    const { offset, limit, version } = readPaginationParams(req.query);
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
  }
  return sendSuccess(res, { data: result });
});

module.exports = {
  getLoginMusicFeedHandler,
};
