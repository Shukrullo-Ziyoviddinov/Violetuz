/**
 * Kanal "Tavsiya etamiz".
 * Nomzodlar shu kanal kino id lari bilan kesiladi, keyin umumiy assembleHomeFeed ishlaydi.
 * home_feed_cache o'qilmaydi va yozilmaydi.
 *
 * @module home-feed/services/channelFeed.service
 */

'use strict';

const { createHash } = require('node:crypto');
const { sanitizeLocalHistory } = require('../../recommendation/services/guestAffinityBuilder.service');
const { badRequest } = require('../../utils/errors');
const { homeFeedWeights } = require('../config/homeFeedWeights');
const { sliceFeedPage } = require('./feedPage');
const { listWatchProgress, isWatchedProgress } = require('../repositories/watchProgress.read');
const { listPersonalSource } = require('../sources/personal.source');
const { listTrendingSource } = require('../sources/trending.source');
const { listFreshSource } = require('../sources/fresh.source');
const { listExplorationSource } = require('../sources/exploration.source');
const {
  listCollaborativeSource,
  listCollaborativeFromSeeds,
} = require('../sources/collaborative.source');
const { assembleHomeFeed } = require('../rank/buildFeed');
const { loadChannelMovieIdSet } = require('../channel/allowIds');

const emptyFeed = (source) => ({ movies: [], source });

/**
 * @param {Set<string>} allowed
 * @param {string|import('mongoose').Types.ObjectId} userId
 * @param {number} nowMs
 */
const buildLoginChannelFeed = async (allowed, userId, nowMs) => {
  const progress = listWatchProgress(userId);
  const watched = progress.then((rows) => new Set(rows.filter((row) => row.watched).map((row) => row.movieId)));
  const [personal, collaborative, trending, fresh, exploration, watchedIds] = await Promise.all([
    listPersonalSource(userId, allowed),
    progress.then((rows) => listCollaborativeSource(userId, allowed, rows)),
    listTrendingSource(allowed),
    listFreshSource(nowMs, allowed),
    watched.then((watchedIds) => listExplorationSource(userId, { watchedIds, allowedMovieIds: allowed })),
    watched,
  ]);

  const feed = await assembleHomeFeed({
    personal,
    collaborative,
    trending,
    fresh,
    exploration,
    watchedIds,
  });

  return {
    movies: feed.movies,
    source: 'channel',
  };
};

/**
 * @param {Set<string>} allowed
 * @param {unknown} localHistory
 * @param {number} nowMs
 */
const buildGuestChannelFeed = async (allowed, localHistory, nowMs, parsedHistory) => {
  const parsed = parsedHistory || sanitizeLocalHistory(localHistory, { nowMs });
  if (!parsed.ok) throw badRequest(parsed.error);

  const watchedIds = new Set();
  const watchedOrder = [];
  for (const event of parsed.events) {
    if (!isWatchedProgress(0, event.r)) continue;
    const movieId = String(event.m);
    watchedIds.add(movieId);
    watchedOrder.push(movieId);
  }
  const seedTake = homeFeedWeights.coOccurrence.recentSeedMovies;
  const seeds = watchedOrder.slice(-Math.max(1, seedTake));

  const [collaborative, trending, fresh, exploration] = await Promise.all([
    listCollaborativeFromSeeds(seeds, allowed),
    listTrendingSource(allowed),
    listFreshSource(nowMs, allowed),
    listExplorationSource(null, { watchedIds, allowedMovieIds: allowed }),
  ]);

  const feed = await assembleHomeFeed({
    personal: [],
    collaborative,
    trending,
    fresh,
    exploration,
    watchedIds,
  });

  return {
    movies: feed.movies,
    source: 'channel_guest',
  };
};

/**
 * @param {{ channelId: string, userId: string|import('mongoose').Types.ObjectId, nowMs?: number }} opts
 */
const getChannelHomeFeed = async ({ channelId, userId, nowMs = Date.now() }) => {
  const allowed = await loadChannelMovieIdSet(channelId);
  if (!allowed.size) return emptyFeed('channel');
  return buildLoginChannelFeed(allowed, userId, nowMs);
};

/**
 * @param {{ channelId: string, localHistory?: unknown, nowMs?: number, parsedHistory?: { ok: boolean, events: Array<Object> } }} opts
 */
const getChannelGuestHomeFeed = async ({
  channelId,
  localHistory = null,
  nowMs = Date.now(),
  parsedHistory,
}) => {
  const parsed = parsedHistory || sanitizeLocalHistory(localHistory, { nowMs });
  if (!parsed.ok) throw badRequest(parsed.error);
  const allowed = await loadChannelMovieIdSet(channelId);
  if (!allowed.size) return emptyFeed('channel_guest');
  return buildGuestChannelFeed(allowed, localHistory, nowMs, parsed);
};

const CHANNEL_SNAPSHOT_TTL_MS = 2 * 60 * 1000;
const CHANNEL_SNAPSHOT_MAX = 150;
const channelSnapshots = new Map();
const channelSnapshotsInflight = new Map();

const channelSnapshotKey = ({ channelId, userId, parsedEvents }) => {
  if (userId != null && userId !== '') {
    return `ch:${channelId}:user:${String(userId)}`;
  }
  const digest = createHash('sha256')
    .update(JSON.stringify(Array.isArray(parsedEvents) ? parsedEvents : []))
    .digest('hex');
  return `ch:${channelId}:guest:${digest}`;
};

const rememberChannelSnapshot = (key, feed, nowMs) => {
  channelSnapshots.delete(key);
  if (channelSnapshots.size >= CHANNEL_SNAPSHOT_MAX) {
    for (const [k, entry] of channelSnapshots.entries()) {
      if (nowMs >= entry.expiresAt) channelSnapshots.delete(k);
      if (channelSnapshots.size < CHANNEL_SNAPSHOT_MAX) break;
    }
  }
  if (channelSnapshots.size >= CHANNEL_SNAPSHOT_MAX) {
    const oldest = channelSnapshots.keys().next().value;
    if (oldest !== undefined) channelSnapshots.delete(oldest);
  }
  channelSnapshots.set(key, { feed, expiresAt: nowMs + CHANNEL_SNAPSHOT_TTL_MS });
};

const readCachedChannelFeed = async (key, nowMs, loader) => {
  const hit = channelSnapshots.get(key);
  if (hit && nowMs < hit.expiresAt) return hit.feed;
  if (channelSnapshotsInflight.has(key)) return channelSnapshotsInflight.get(key);
  const job = Promise.resolve()
    .then(loader)
    .then((feed) => {
      rememberChannelSnapshot(key, feed, nowMs);
      return feed;
    })
    .finally(() => {
      channelSnapshotsInflight.delete(key);
    });
  channelSnapshotsInflight.set(key, job);
  return job;
};

const getChannelHomeFeedPage = async ({
  channelId,
  userId,
  offset = 0,
  limit = 12,
  version,
  nowMs = Date.now(),
}) => {
  const key = channelSnapshotKey({ channelId, userId });
  const feed = await readCachedChannelFeed(key, nowMs, () =>
    getChannelHomeFeed({ channelId, userId, nowMs })
  );
  const page = await sliceFeedPage(feed.movies, {
    offset,
    limit,
    version,
    includeGenres: false,
  });
  return { ...page, source: feed.source };
};

const getChannelGuestHomeFeedPage = async ({
  channelId,
  localHistory = null,
  offset = 0,
  limit = 12,
  version,
  nowMs = Date.now(),
}) => {
  const parsed = sanitizeLocalHistory(localHistory, { nowMs });
  if (!parsed.ok) throw badRequest(parsed.error);
  const key = channelSnapshotKey({ channelId, parsedEvents: parsed.events });
  const feed = await readCachedChannelFeed(key, nowMs, () =>
    getChannelGuestHomeFeed({ channelId, localHistory, nowMs, parsedHistory: parsed })
  );
  const page = await sliceFeedPage(feed.movies, {
    offset,
    limit,
    version,
    includeGenres: false,
  });
  return { ...page, source: feed.source };
};

module.exports = {
  getChannelHomeFeed,
  getChannelGuestHomeFeed,
  getChannelHomeFeedPage,
  getChannelGuestHomeFeedPage,
};
