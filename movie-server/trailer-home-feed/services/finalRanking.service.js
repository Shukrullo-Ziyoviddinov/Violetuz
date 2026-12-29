'use strict';
const { validateCandidateContext } = require('../candidates/buildCandidatePools');
const { buildRepetitionState } = require('../rank/repetition');
const { rankTrailerCandidates } = require('../rank/rankCandidates');
const { trailerHomeFeedWeights } = require('../config/trailerHomeFeedWeights');

const createFinalRankingService = ({ readProfile, readHistory, collectCandidates }) => ({
  async rank({ sessionSeed, nowMs = Date.now(), limit, excludeKeys: previouslyShown = [], previousItems = [] } = {}) {
    validateCandidateContext({ sessionSeed, nowMs });
    if (limit !== undefined && (!Number.isSafeInteger(limit) || limit < 1 || limit > trailerHomeFeedWeights.feed.size)) throw new TypeError('Invalid trailer feed size');
    const [profile, history] = await Promise.all([readProfile({ nowMs }), readHistory({ nowMs })]);
    const repetitionState = buildRepetitionState({ ...history, nowMs });
    const excludeKeys = [...new Set([...previouslyShown, ...(profile?.excludedTrailerKeys || []), ...repetitionState.hardExcludedKeys])];
    const candidateSnapshot = await collectCandidates({ profile, excludeKeys, sessionSeed, nowMs });
    return rankTrailerCandidates({ candidateSnapshot, profile, repetitionState, sessionSeed, nowMs, limit, previousItems });
  },
});

const candidatesForProfile = ({ profile, ...context }) => {
  const { createDefaultCandidateService } = require('./candidates.service');
  return createDefaultCandidateService(async () => profile).collect(context);
};

const toEpochMs = (value) => {
  if (value == null) return NaN;
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
};

const rankAccountTrailerFeed = async (userId, options) => {
  if (!userId) throw new TypeError('Account identity is required');
  const { createPersonalTasteService } = require('./personalTaste.service');
  const { readBoundedTrailerCatalog } = require('../repositories/trailerCatalog.read');
  const { cachedRead } = require('./candidates.service');
  const { createPersonalTasteReader } = require('../repositories/personalTaste.read');

  const readAccountData = createPersonalTasteReader({
    actionModel: require('../models/TrailerSignalAction.model'),
    trailerProgressModel: require('../models/TrailerProgressSession.model'),
    reactionModel: require('../../models/UserReaction.model'),
    movieAffinityModel: require('../../recommendation/models/UserAffinity.model'),
    movieProgressModel: require('../../recommendation/models/UserMovieProgress.model'),
  });

  // Read account history collections once per ranking call instead of querying
  // TrailerProgressSession, TrailerSignalAction, and UserReaction twice.
  let sharedRawPromise = null;
  const getSharedRaw = (nowMs) => {
    if (!sharedRawPromise) {
      sharedRawPromise = readAccountData(userId, { nowMs });
    }
    return sharedRawPromise;
  };

  const tasteService = createPersonalTasteService({
    readCatalog: () => cachedRead('catalog', readBoundedTrailerCatalog),
    readAccountData: (_uid, { nowMs }) => getSharedRaw(nowMs),
  });

  const readHistory = async ({ nowMs }) => {
    const raw = await getSharedRaw(nowMs);
    const impressionMinMs = nowMs - trailerHomeFeedWeights.repetition.impressionLookbackHours * 3600_000;
    const dislikeMinMs = nowMs - trailerHomeFeedWeights.repetition.dislikedCooldownDays * 86400_000;
    return {
      sessions: raw.sessions || [],
      actions: (raw.actions || []).filter((row) => {
        if (row?.type !== 'impression') return false;
        const ms = toEpochMs(row.occurredAt);
        return ms >= impressionMinMs && ms <= nowMs;
      }),
      reactions: (raw.reactions || []).filter((row) => {
        if (row?.type !== 'movieTriller') return false;
        const ms = toEpochMs(row.updatedAt);
        return ms >= dislikeMinMs && ms <= nowMs;
      }),
    };
  };

  return createFinalRankingService({
    readProfile: ({ nowMs }) => tasteService.account(userId, { nowMs }),
    readHistory,
    collectCandidates: candidatesForProfile,
  }).rank(options);
};

const COLD_GUEST_TRAILER_TTL_MS = 2 * 60 * 1000;
const COLD_GUEST_TRAILER_STALE_MS = 15 * 60 * 1000;
let coldGuestTrailerCache = null;
let coldGuestTrailerInflight = null;

const isColdGuestTrailerRequest = (history = {}, options = {}) =>
  (!history.sessions || history.sessions.length === 0) &&
  (!history.actions || history.actions.length === 0) &&
  (!history.movieHistory || history.movieHistory.length === 0) &&
  (!options.excludeKeys || options.excludeKeys.length === 0) &&
  (!options.previousItems || options.previousItems.length === 0);

const rankGuestTrailerFeed = async (history = {}, options = {}) => {
  const { guestPersonalTaste } = require('./personalTaste.service');
  const run = () => createFinalRankingService({
    readProfile: ({ nowMs }) => guestPersonalTaste(history, { nowMs }),
    readHistory: async () => ({ sessions: history.sessions || [], actions: history.actions || [], reactions: [] }),
    collectCandidates: candidatesForProfile,
  }).rank(options);

  if (isColdGuestTrailerRequest(history, options)) {
    const now = options.nowMs ?? Date.now();
    const refresh = () => {
      if (coldGuestTrailerInflight) return coldGuestTrailerInflight;
      coldGuestTrailerInflight = run().then((value) => {
        coldGuestTrailerCache = {
          value,
          createdAt: Date.now(),
          expiresAt: Date.now() + COLD_GUEST_TRAILER_TTL_MS,
          staleUntil: Date.now() + COLD_GUEST_TRAILER_STALE_MS,
        };
        return value;
      }).finally(() => {
        coldGuestTrailerInflight = null;
      });
      return coldGuestTrailerInflight;
    };

    if (coldGuestTrailerCache && now >= coldGuestTrailerCache.createdAt && now < coldGuestTrailerCache.staleUntil) {
      if (now >= coldGuestTrailerCache.expiresAt) {
        refresh().catch(() => {});
      }
      return coldGuestTrailerCache.value;
    }
    return refresh();
  }

  return run();
};

module.exports = { createFinalRankingService, rankAccountTrailerFeed, rankGuestTrailerFeed };
