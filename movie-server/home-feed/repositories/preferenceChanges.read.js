'use strict';

const { UserRecommendation, WatchEvent } = require('../../recommendation/models');
const { excludedCategoryMatch } = require('./excludedCategory');
const { parseUserId } = require('./parseUserId');

// Watch events are persisted at the existing affinity threshold. Ordinary
// progress heartbeats are not used as a cache invalidation signal.
const hasPreferenceChangesSince = async (userId, since) => {
  const uid = parseUserId(userId);
  if (!uid) return false;
  const match = { userId: uid, ...excludedCategoryMatch() };
  const [watch, recommendation] = await Promise.all([
    WatchEvent.exists({ ...match, createdAt: { $gte: since } }),
    UserRecommendation.exists({ ...match, generatedAt: { $gte: since } }),
  ]);
  return Boolean(watch || recommendation);
};

module.exports = { hasPreferenceChangesSince };
