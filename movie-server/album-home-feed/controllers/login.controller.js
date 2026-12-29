/**
 * GET /api/album-home-feed
 * userId cookie sessiyadan. Query dagi userId o'qilmaydi.
 *
 * @module album-home-feed/controllers/login.controller
 */

'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const {
  hasPaginationParams,
  readPaginationParams,
  paginateArray,
} = require('../../utils/paginateFeed');
const { getLoginAlbumFeed } = require('../services/loginFeed.service');
const { hydrateMusicWindowRows } = require('../../utils/hydrateMusicWindow');

const getLoginAlbumFeedHandler = asyncHandler(async (req, res) => {
  const result = await getLoginAlbumFeed(req.authUser._id);
  if (hasPaginationParams(req.query)) {
    const { offset, limit, version } = readPaginationParams(req.query);
    const page = paginateArray(result.albums, { offset, limit, version });
    const hydrated = await hydrateMusicWindowRows(page.items, 'album');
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
  getLoginAlbumFeedHandler,
};
