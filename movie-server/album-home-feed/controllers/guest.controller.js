/**
 * POST /api/album-home-feed/guest
 * Bazaga yozilmaydi.
 *
 * @module album-home-feed/controllers/guest.controller
 */

'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const {
  hasPaginationParams,
  readPaginationParams,
  paginateArray,
} = require('../../utils/paginateFeed');
const { buildGuestAlbumFeed } = require('../services/guestFeed.service');

const postGuestAlbumFeed = asyncHandler(async (req, res) => {
  const result = await buildGuestAlbumFeed({
    localHistory: req.body?.localHistory,
  });

  if (hasPaginationParams(req.query) || hasPaginationParams(req.body)) {
    const { offset, limit, version } = readPaginationParams(req.query, req.body);
    const page = paginateArray(result.albums, { offset, limit, version });
    return sendSuccess(res, {
      data: {
        ...page,
        source: result.source,
      },
    });
  }

  return sendSuccess(res, { data: result });
});

module.exports = {
  postGuestAlbumFeed,
};
