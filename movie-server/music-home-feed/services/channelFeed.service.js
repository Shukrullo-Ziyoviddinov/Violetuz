/**
 * Kanal "Siz uchun tavsiyalar".
 * Nomzodlar shu kanal qo'shiq id lari bilan kesiladi, keyin umumiy assembleMusicFeed ishlaydi.
 * music_home_feed_cache o'qilmaydi va yozilmaydi.
 *
 * @module music-home-feed/services/channelFeed.service
 */

'use strict';

const { createHash } = require('node:crypto');
const { sanitizeLocalHistory } = require('../../recommendation-music/services/guestAffinityBuilder.service');
const { badRequest } = require('../../utils/errors');
const { paginateArray } = require('../../utils/paginateFeed');
const { hydrateMusicWindowRows } = require('../../utils/hydrateMusicWindow');
const { musicHomeFeedWeights } = require('../config/musicHomeFeedWeights');
const { isMusicContentType } = require('../repositories/musicContent');
const { mapDurationByIds } = require('../repositories/catalog.read');
const { listListenProgress } = require('../repositories/listenProgress.read');
const { listPersonalSource } = require('../sources/personal.source');
const { listTrendingSource } = require('../sources/trending.source');
const { listFreshSource } = require('../sources/fresh.source');
const { listExplorationSource } = require('../sources/exploration.source');
const {
  listCollaborativeSource,
  listCollaborativeFromSeeds,
} = require('../sources/collaborative.source');
const { assembleMusicFeed } = require('../rank/buildFeed');
const { listenedIdsFromMusicEvents } = require('./guestFeed.service');
const { loadChannelMusicIdSet } = require('../channel/allowIds');

const emptyFeed = (source) => ({ tracks: [], source });

/**
 * @param {Set<string>} allowed
 * @param {string|import('mongoose').Types.ObjectId} userId
 * @param {number} nowMs
 */
const buildLoginChannelFeed = async (allowed, userId, nowMs) => {
  const [personal, collaborative, trending, fresh, progress] = await Promise.all([
    listPersonalSource(userId, allowed),
    listCollaborativeSource(userId, allowed),
    listTrendingSource(allowed),
    listFreshSource(nowMs, allowed),
    listListenProgress(userId),
  ]);

  const listenedIds = new Set(
    (progress || []).filter((row) => row.listened).map((row) => row.contentId)
  );
  const exploration = await listExplorationSource(userId, { listenedIds, allowedContentIds: allowed });
  const feed = await assembleMusicFeed({
    personal,
    collaborative,
    trending,
    fresh,
    exploration,
    listenedIds,
  });

  return {
    tracks: feed.tracks,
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

  const musicEvents = parsed.events.filter((event) => isMusicContentType(event.ct));
  const durations = await mapDurationByIds(musicEvents.map((event) => event.m));
  const { listenedIds, listenedOrder } = listenedIdsFromMusicEvents(musicEvents, durations);
  const seedTake = musicHomeFeedWeights.coOccurrence.recentSeedTracks;
  const seeds = listenedOrder.slice(-Math.max(1, seedTake));

  const [collaborative, trending, fresh, exploration] = await Promise.all([
    listCollaborativeFromSeeds(seeds, allowed),
    listTrendingSource(allowed),
    listFreshSource(nowMs, allowed),
    listExplorationSource(null, { listenedIds, allowedContentIds: allowed }),
  ]);

  const feed = await assembleMusicFeed({
    personal: [],
    collaborative,
    trending,
    fresh,
    exploration,
    listenedIds,
  });

  return {
    tracks: feed.tracks,
    source: 'channel_guest',
  };
};

/**
 * @param {{ channelId: string, userId: string|import('mongoose').Types.ObjectId, nowMs?: number }} opts
 */
const getChannelMusicFeed = async ({ channelId, userId, nowMs = Date.now() }) => {
  const allowed = await loadChannelMusicIdSet(channelId);
  if (!allowed.size) return emptyFeed('channel');
  return buildLoginChannelFeed(allowed, userId, nowMs);
};

/**
 * @param {{ channelId: string, localHistory?: unknown, nowMs?: number, parsedHistory?: { ok: boolean, events: Array<Object> } }} opts
 */
const getChannelGuestMusicFeed = async ({
  channelId,
  localHistory = null,
  nowMs = Date.now(),
  parsedHistory,
}) => {
  const parsed = parsedHistory || sanitizeLocalHistory(localHistory, { nowMs });
  if (!parsed.ok) throw badRequest(parsed.error);
  const allowed = await loadChannelMusicIdSet(channelId);
  if (!allowed.size) return emptyFeed('channel_guest');
  return buildGuestChannelFeed(allowed, localHistory, nowMs, parsed);
};

const CHANNEL_MUSIC_SNAPSHOT_TTL_MS = 2 * 60 * 1000;
const CHANNEL_MUSIC_SNAPSHOT_MAX = 150;
const channelMusicSnapshots = new Map();
const channelMusicSnapshotsInflight = new Map();

const channelMusicSnapshotKey = ({ channelId, userId, parsedEvents }) => {
  if (userId != null && userId !== '') {
    return `ch-music:${channelId}:user:${String(userId)}`;
  }
  const digest = createHash('sha256')
    .update(JSON.stringify(Array.isArray(parsedEvents) ? parsedEvents : []))
    .digest('hex');
  return `ch-music:${channelId}:guest:${digest}`;
};

const rememberChannelMusicSnapshot = (key, feed, nowMs) => {
  channelMusicSnapshots.delete(key);
  if (channelMusicSnapshots.size >= CHANNEL_MUSIC_SNAPSHOT_MAX) {
    for (const [k, entry] of channelMusicSnapshots.entries()) {
      if (nowMs >= entry.expiresAt) channelMusicSnapshots.delete(k);
      if (channelMusicSnapshots.size < CHANNEL_MUSIC_SNAPSHOT_MAX) break;
    }
  }
  if (channelMusicSnapshots.size >= CHANNEL_MUSIC_SNAPSHOT_MAX) {
    const oldest = channelMusicSnapshots.keys().next().value;
    if (oldest !== undefined) channelMusicSnapshots.delete(oldest);
  }
  channelMusicSnapshots.set(key, { feed, expiresAt: nowMs + CHANNEL_MUSIC_SNAPSHOT_TTL_MS });
};

const readCachedChannelMusicFeed = async (key, nowMs, loader) => {
  const hit = channelMusicSnapshots.get(key);
  if (hit && nowMs < hit.expiresAt) return hit.feed;
  if (channelMusicSnapshotsInflight.has(key)) return channelMusicSnapshotsInflight.get(key);
  const job = Promise.resolve()
    .then(loader)
    .then((feed) => {
      rememberChannelMusicSnapshot(key, feed, nowMs);
      return feed;
    })
    .finally(() => {
      channelMusicSnapshotsInflight.delete(key);
    });
  channelMusicSnapshotsInflight.set(key, job);
  return job;
};

const getChannelMusicFeedPage = async ({
  channelId,
  userId,
  offset = 0,
  limit = 10,
  version,
  nowMs = Date.now(),
}) => {
  const key = channelMusicSnapshotKey({ channelId, userId });
  const feed = await readCachedChannelMusicFeed(key, nowMs, () =>
    getChannelMusicFeed({ channelId, userId, nowMs })
  );
  const page = paginateArray(feed.tracks, { offset, limit, version });
  const hydrated = await hydrateMusicWindowRows(page.items, 'music');
  return {
    ...page,
    items: hydrated.items,
    artists: hydrated.artists,
    source: feed.source,
  };
};

const getChannelGuestMusicFeedPage = async ({
  channelId,
  localHistory = null,
  offset = 0,
  limit = 10,
  version,
  nowMs = Date.now(),
}) => {
  const parsed = sanitizeLocalHistory(localHistory, { nowMs });
  if (!parsed.ok) throw badRequest(parsed.error);
  const key = channelMusicSnapshotKey({ channelId, parsedEvents: parsed.events });
  const feed = await readCachedChannelMusicFeed(key, nowMs, () =>
    getChannelGuestMusicFeed({ channelId, localHistory, nowMs, parsedHistory: parsed })
  );
  const page = paginateArray(feed.tracks, { offset, limit, version });
  const hydrated = await hydrateMusicWindowRows(page.items, 'music');
  return {
    ...page,
    items: hydrated.items,
    artists: hydrated.artists,
    source: feed.source,
  };
};

module.exports = {
  getChannelMusicFeed,
  getChannelGuestMusicFeed,
  getChannelMusicFeedPage,
  getChannelGuestMusicFeedPage,
};
