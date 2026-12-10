'use strict';

const { createHash } = require('node:crypto');
const { badRequest, createHttpError } = require('../../utils/errors');

function sliceTrillerWindow(items, { offset, limit, version }) {
  const start = Number(offset);
  const take = Number(limit);
  if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(take) || take < 1 || take > 40) {
    throw badRequest('Invalid triller window');
  }
  const cards = items.filter((item) => item?.id != null && item.title && item.video && item.videoImg);
  const currentVersion = createHash('sha256')
    .update(JSON.stringify(cards.map(({ id }) => id)))
    .digest('hex');
  if (version && version !== currentVersion) {
    throw createHttpError(409, 'Recommendations changed; refresh recommendations');
  }
  const page = cards.slice(start, start + take);
  const nextOffset = start + page.length;
  return { items: page, nextOffset, hasMore: nextOffset < cards.length, version: currentVersion };
}

module.exports = { sliceTrillerWindow };
