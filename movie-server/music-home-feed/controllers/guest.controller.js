/**
 * POST /api/music-home-feed/guest
 *
 * @module music-home-feed/controllers/guest.controller
 */

'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const {
  hasPaginationParams,
  readPaginationParams,
  paginateArray,
} = require('../../utils/paginateFeed');
const { buildGuestMusicFeed } = require('../services/guestFeed.service');
const { hydrateMusicWindowRows } = require('../../utils/hydrateMusicWindow');

const postGuestMusicFeed = asyncHandler(async (req, res) => {
  const result = await buildGuestMusicFeed({
    localHistory: req.body?.localHistory,
  });

  if (hasPaginationParams(req.query) || hasPaginationParams(req.body)) {
    const { offset, limit, version } = readPaginationParams(req.query, req.body);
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
  postGuestMusicFeed,
};
