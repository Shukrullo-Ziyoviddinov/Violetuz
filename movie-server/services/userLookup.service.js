const mongoose = require('mongoose');
const User = require('../models/User.model');
const { normalizeLookupQuery, rankLookupUsers } = require('../utils/userLookupRank');

const RESULT_LIMIT = 20;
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

  const stem = query.slice(0, Math.min(3, query.length));
  const filter = {
    usernameNormalized: { $regex: `^${escapeRegex(stem)}` },
  };
  if (excludeId && mongoose.Types.ObjectId.isValid(String(excludeId))) {
    filter._id = { $ne: excludeId };
  }

  const candidates = await User.find(filter, PROJECTION).limit(CANDIDATE_LIMIT).lean();
  return rankLookupUsers(candidates, query).slice(0, RESULT_LIMIT).map(toCard).filter((user) => user.id);
};

module.exports = {
  lookupUsers,
};
