const Group = require('../models/Group.model');
const {
  normalizeUsername,
  assertUsernameFormat,
  checkVioletUsernameAvailability,
} = require('../../services/channelUsername');
const { badRequest } = require('../../utils/errors');
const { assertR2MediaUrl } = require('../../utils/assertR2MediaUrl');

const NAME_MAX = 80;

const checkGroupUsernameAvailability = (rawUsername, excludeGroupId = null) =>
  checkVioletUsernameAvailability(rawUsername, { excludeGroupId });

const createGroup = async ({ ownerId, name, avatar, visibility, username }) => {
  const owner = ownerId;
  if (!owner) {
    throw badRequest('Guruh yaratuvchi kerak');
  }

  const trimmedName = String(name || '').trim();
  if (!trimmedName) {
    throw badRequest('Guruh nomi majburiy');
  }
  if (trimmedName.length > NAME_MAX) {
    throw badRequest(`Guruh nomi ${NAME_MAX} belgidan oshmasin`);
  }

  const vis = String(visibility || 'secret').trim() === 'public' ? 'public' : 'secret';
  const avatarUrl = assertR2MediaUrl(avatar, {
    field: 'avatar',
    allowEmpty: true,
    allowLegacyRelative: false,
    requirePrefix: 'groups/',
  });

  const doc = {
    ownerId: owner,
    name: trimmedName,
    avatar: avatarUrl || '',
    visibility: vis,
    members: [owner],
  };

  if (vis === 'public') {
    const cleanUsername = normalizeUsername(username);
    assertUsernameFormat(cleanUsername);
    const availability = await checkGroupUsernameAvailability(cleanUsername);
    if (!availability.available) {
      throw badRequest('Bu username band', { field: 'username' });
    }
    doc.username = cleanUsername;
  }

  try {
    const group = await Group.create(doc);
    return group.toPublicJSON({ includeSecret: true });
  } catch (err) {
    if (err?.code === 11000) {
      const key = err.keyPattern && Object.keys(err.keyPattern)[0];
      if (key === 'usernameNormalized') {
        throw badRequest('Bu username band', { field: 'username' });
      }
      throw badRequest('Guruh yaratilmadi');
    }
    if (err?.name === 'ValidationError') {
      throw badRequest(err.message);
    }
    throw err;
  }
};

module.exports = {
  checkGroupUsernameAvailability,
  createGroup,
};
