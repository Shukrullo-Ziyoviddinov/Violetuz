'use strict';

const { createHash } = require('node:crypto');
const { badRequest, createHttpError } = require('../utils/errors');

/**
 * Slices pre-ranked similar trailers without altering ranking order.
 * @param {Array<Object>} items
 * @param {{ offset?: unknown, limit?: unknown, version?: string }} window
 */
function sliceSimilarTrailerWindow(items, { offset, limit, version } = {}) {
  const start = Number(offset);
  const take = Number(limit);
  if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(take) || take < 1 || take > 40) {
    throw badRequest('Invalid similar trailer window');
  }
  const list = Array.isArray(items) ? items : [];
  const currentVersion = createHash('sha256')
    .update(JSON.stringify(list.map((item) => [item?.movieId ?? null, item?.id ?? null])))
    .digest('hex');
  if (version && version !== currentVersion) {
    throw createHttpError(409, 'Similar trailers changed; refresh recommendations');
  }
  const page = list.slice(start, start + take);
  const nextOffset = start + page.length;
  return { items: page, nextOffset, hasMore: nextOffset < list.length, version: currentVersion };
}

module.exports = { sliceSimilarTrailerWindow };
