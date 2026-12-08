const User = require('../models/User.model');
const Channel = require('../models/Channel.model');
const Group = require('../groups/models/Group.model');
const { badRequest } = require('../utils/errors');

/** Userdagi qoida bilan bir xil: 3–30, harf, raqam, _ yoki . */
const USERNAME_RE = /^[a-zA-Z0-9_.]{3,30}$/;

const normalizeUsername = (raw) => String(raw || '').trim().replace(/^@+/, '');

const assertUsernameFormat = (username) => {
  if (String(username || '').includes('-')) {
    throw badRequest('- belgi mumkun emas');
  }
  if (!USERNAME_RE.test(username)) {
    throw badRequest('Username 3–30 belgi: harf, raqam, _ yoki .');
  }
};

const asNormalized = (usernameNormalized) =>
  String(usernameNormalized || '').trim().toLowerCase();

/**
 * Uch kolleksiya alohida qoladi (users / channels / groups).
 * Faqat usernameNormalized stringi solishtiriladi — id lar aralashmaydi.
 */
const userHoldsUsername = async (usernameNormalized, excludeUserId = null) => {
  const normalized = asNormalized(usernameNormalized);
  if (!normalized) return false;

  const query = { usernameNormalized: normalized };
  if (excludeUserId) query._id = { $ne: excludeUserId };

  const row = await User.findOne(query).select('_id').lean();
  return Boolean(row);
};

const channelHoldsUsername = async (usernameNormalized, excludeChannelId = null) => {
  const normalized = asNormalized(usernameNormalized);
  if (!normalized) return false;

  const query = { usernameNormalized: normalized };
  const excludeId = String(excludeChannelId || '').trim();
  if (excludeId) query.id = { $ne: excludeId };

  const row = await Channel.findOne(query).select('_id').lean();
  return Boolean(row);
};

const groupHoldsUsername = async (usernameNormalized, excludeGroupId = null) => {
  const normalized = asNormalized(usernameNormalized);
  if (!normalized) return false;

  const query = { usernameNormalized: normalized };
  if (excludeGroupId) query._id = { $ne: excludeGroupId };

  const row = await Group.findOne(query).select('_id').lean();
  return Boolean(row);
};

const groupHoldsSecretToken = async (slug, excludeGroupId = null) => {
  const normalized = asNormalized(slug);
  if (!normalized) return false;

  const query = { secretToken: normalized };
  if (excludeGroupId) query._id = { $ne: excludeGroupId };

  const row = await Group.findOne(query).select('_id').lean();
  return Boolean(row);
};

const isVioletUsernameTaken = async (
  usernameNormalized,
  { excludeUserId = null, excludeChannelId = null, excludeGroupId = null } = {}
) => {
  const normalized = asNormalized(usernameNormalized);
  if (!normalized) return false;

  const [byUser, byChannel, byGroup, bySecret] = await Promise.all([
    userHoldsUsername(normalized, excludeUserId),
    channelHoldsUsername(normalized, excludeChannelId),
    groupHoldsUsername(normalized, excludeGroupId),
    groupHoldsSecretToken(normalized, excludeGroupId),
  ]);

  return Boolean(byUser || byChannel || byGroup || bySecret);
};

const checkVioletUsernameAvailability = async (
  rawUsername,
  excludes = {}
) => {
  const username = normalizeUsername(rawUsername);
  if (!username) {
    throw badRequest('Username majburiy');
  }
  assertUsernameFormat(username);

  const usernameNormalized = username.toLowerCase();
  const taken = await isVioletUsernameTaken(usernameNormalized, excludes);

  return {
    username,
    available: !taken,
    message: taken ? 'Bu username band' : "Username bo'sh",
  };
};

/** Kanal yaratish/tahrir: user, boshqa kanal, guruh. */
const checkChannelUsernameAvailability = (rawUsername, excludeChannelId = null) =>
  checkVioletUsernameAvailability(rawUsername, { excludeChannelId });

module.exports = {
  USERNAME_RE,
  normalizeUsername,
  assertUsernameFormat,
  channelHoldsUsername,
  userHoldsUsername,
  groupHoldsUsername,
  groupHoldsSecretToken,
  isVioletUsernameTaken,
  checkVioletUsernameAvailability,
  checkChannelUsernameAvailability,
};
