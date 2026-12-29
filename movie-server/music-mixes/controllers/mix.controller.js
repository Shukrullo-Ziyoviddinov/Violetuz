/**
 * GET /api/music/mixes
 * userId cookie dan. Query dagi userId o'qilmaydi.
 * Faqat music_mixes. Bo'sh bo'lsa bo'sh ro'yxat.
 *
 * @module music-mixes/controllers/mix.controller
 */

'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const {
  hasPaginationParams,
  readPaginationParams,
  paginateArray,
} = require('../../utils/paginateFeed');
const { listReadyMixes } = require('../services/getMixes.service');
const { hydrateMixCovers } = require('../../utils/hydrateMusicWindow');

const getMixes = asyncHandler(async (req, res) => {
  const mixes = await listReadyMixes(req.authUser._id);
  if (hasPaginationParams(req.query)) {
    const { offset, limit, version } = readPaginationParams(req.query);
    const page = paginateArray(mixes, {
      offset,
      limit,
      version,
      getKey: (mix) => `${mix?.contentType || 'music'}:${mix?.genre || ''}`,
    });
    const items = await hydrateMixCovers(page.items);
    return sendSuccess(res, { data: { ...page, items } });
  }
  return sendSuccess(res, { data: { mixes } });
});

module.exports = {
  getMixes,
};
