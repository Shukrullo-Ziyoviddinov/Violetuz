'use strict';

const { badRequest } = require('./errors');

const DEFAULT_PAGE_LIMIT = 24;
const MAX_PAGE_LIMIT = 100;
const MAX_BY_IDS = 100;

const parseNumericIds = (rawIds) => {
  if (rawIds == null) return null;
  const list = String(rawIds)
    .split(',')
    .map((v) => Number(v.trim()))
    .filter((n) => Number.isSafeInteger(n) && n > 0);
  if (!list.length || list.length > MAX_BY_IDS) {
    throw badRequest('Invalid ids query (1..100 positive integers required)');
  }
  return [...new Set(list)];
};

const parseStringIds = (rawIds) => {
  if (rawIds == null) return null;
  const list = String(rawIds)
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  if (!list.length || list.length > MAX_BY_IDS) {
    throw badRequest('Invalid ids query (1..100 non-empty ids required)');
  }
  return [...new Set(list)];
};

const readCatalogPageOptions = (filters = {}) => {
  const hasPaging = filters.offset !== undefined || filters.limit !== undefined;
  if (!hasPaging) return null;
  const parsedOffset = Number(filters.offset);
  const offset = Number.isFinite(parsedOffset) && parsedOffset >= 0 ? Math.floor(parsedOffset) : 0;
  const parsedLimit = Number(filters.limit);
  const limit = Number.isFinite(parsedLimit) && parsedLimit >= 1
    ? Math.min(MAX_PAGE_LIMIT, Math.floor(parsedLimit))
    : DEFAULT_PAGE_LIMIT;
  return { offset, limit };
};

const queryCatalogList = async (Model, {
  query = {},
  sort = { id: 1 },
  projection,
  stripMongoId,
  pageOptions = null,
}) => {
  if (!pageOptions) {
    const cursor = Model.find(query, projection).sort(sort);
    const docs = await cursor.lean();
    return docs.map(stripMongoId);
  }

  const { offset, limit } = pageOptions;
  const [docs, total] = await Promise.all([
    Model.find(query, projection).sort(sort).skip(offset).limit(limit).lean(),
    Model.countDocuments(query),
  ]);
  const items = docs.map(stripMongoId);
  const nextOffset = offset + items.length;
  return {
    items,
    total,
    hasMore: nextOffset < total,
    nextOffset,
  };
};

module.exports = {
  parseNumericIds,
  parseStringIds,
  readCatalogPageOptions,
  queryCatalogList,
};
