'use strict';

const crypto = require('crypto');

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/**
 * Checks whether pagination parameters were explicitly requested.
 *
 * @param {Object} source
 * @returns {boolean}
 */
const hasPaginationParams = (source = {}) =>
  source?.offset !== undefined || source?.limit !== undefined;

/**
 * Parses offset/limit/version from query and/or body.
 *
 * @param {Object} [query]
 * @param {Object} [body]
 * @param {number} [defaultLimit]
 * @returns {{ offset: number, limit: number, version: string|null }}
 */
const readPaginationParams = (query = {}, body = {}, defaultLimit = DEFAULT_LIMIT) => {
  const rawOffset = query?.offset ?? body?.offset;
  const rawLimit = query?.limit ?? body?.limit;
  const rawVersion = query?.version ?? body?.version;

  const parsedOffset = Number(rawOffset);
  const offset = Number.isFinite(parsedOffset) && parsedOffset >= 0
    ? Math.floor(parsedOffset)
    : 0;

  const parsedLimit = Number(rawLimit);
  const limit = Number.isFinite(parsedLimit) && parsedLimit >= 1
    ? Math.min(MAX_LIMIT, Math.floor(parsedLimit))
    : defaultLimit;

  const version = rawVersion != null && String(rawVersion).trim() !== ''
    ? String(rawVersion).trim()
    : null;

  return { offset, limit, version };
};

/**
 * Builds a deterministic short version hash for an ordered list of items.
 *
 * @param {Array} items
 * @param {Function} [getKey]
 * @returns {string}
 */
const buildListVersion = (items = [], getKey) => {
  const keys = (Array.isArray(items) ? items : []).map((item, idx) => {
    if (typeof getKey === 'function') return String(getKey(item, idx));
    if (item && typeof item === 'object') {
      return String(
        item.contentId ?? item.id ?? item._id ?? item.artistId ?? item.genre ?? idx
      );
    }
    return String(item ?? idx);
  });
  return crypto.createHash('sha1').update(keys.join(',')).digest('hex').slice(0, 12);
};

/**
 * Slices an ordered array into a paged response compatible with frontend usePagedList.
 *
 * @param {Array} items
 * @param {{ offset?: number, limit?: number, version?: string|null, getKey?: Function }} [opts]
 * @returns {{ items: Array, hasMore: boolean, nextOffset: number, version: string, total: number }}
 */
const paginateArray = (items = [], opts = {}) => {
  const list = Array.isArray(items) ? items : [];
  const total = list.length;
  const offset = Math.max(0, Math.floor(Number(opts.offset) || 0));
  const limit = Math.max(1, Math.min(MAX_LIMIT, Math.floor(Number(opts.limit) || DEFAULT_LIMIT)));
  const currentVersion = buildListVersion(list, opts.getKey);

  if (offset > 0 && opts.version && opts.version !== currentVersion) {
    const err = new Error('Feed version changed');
    err.status = 409;
    throw err;
  }

  const sliced = list.slice(offset, offset + limit);
  const nextOffset = offset + sliced.length;

  return {
    items: sliced,
    hasMore: nextOffset < total,
    nextOffset,
    version: currentVersion,
    total,
  };
};

module.exports = {
  hasPaginationParams,
  readPaginationParams,
  buildListVersion,
  paginateArray,
};
