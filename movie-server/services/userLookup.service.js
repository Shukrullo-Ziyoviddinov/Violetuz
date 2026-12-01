const mongoose = require('mongoose');
const User = require('../models/User.model');
const { normalizeLookupQuery, rankLookupUsers } = require('../utils/userLookupRank');

const CANDIDATE_LIMIT = 80;

const PROJECTION = {
  username: 1,
  usernameNormalized: 1,
  name: 1,
  avatar: 1,
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const toCard = (user) => ({
  id: String(user?._id || ''),
  name: user?.name || '',
  username: user?.username || '',
  avatar: user?.avatar || '',
});

const lookupUsers = async (rawQuery, excludeId) => {
  const query = normalizeLookupQuery(rawQuery);
  if (!query) return [];

  const hiddenIds = [];
  if (excludeId && mongoose.Types.ObjectId.isValid(String(excludeId))) {
    hiddenIds.push(excludeId);
  }

  const exact = await User.findOne(
    { usernameNormalized: query, ...(hiddenIds.length ? { _id: { $nin: hiddenIds } } : {}) },
    PROJECTION,
  ).lean();
  if (exact?._id) hiddenIds.push(exact._id);

  const stem = query.slice(0, Math.min(3, query.length));
  const filter = {
    usernameNormalized: { $regex: `^${escapeRegex(stem)}` },
  };
  if (hiddenIds.length) filter._id = { $nin: hiddenIds };

  const candidates = await User.find(filter, PROJECTION).limit(CANDIDATE_LIMIT).lean();
  const similar = rankLookupUsers(candidates, query).map(toCard).filter((user) => user.id);
  const exactCard = exact ? toCard(exact) : null;
  return exactCard?.id ? [exactCard, ...similar] : similar;
};

module.exports = {
  lookupUsers,
};
