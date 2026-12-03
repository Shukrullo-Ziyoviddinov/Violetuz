const mongoose = require('mongoose');
const User = require('../models/User.model');
const repostService = require('./repost.service');
const followingService = require('./following.service');
const { notFound } = require('../utils/errors');

const USER_ID_RE = /^[a-f0-9]{24}$/i;
const PUBLIC_USER_FIELDS = 'name username avatar bio';

const toPublicUser = (user, hideAvatar = false) => ({
  id: String(user._id),
  name: user.name || '',
  username: user.username || '',
  avatar: hideAvatar ? '' : user.avatar || '',
  bio: user.bio || '',
});

/**
 * Boshqa odam profilini o‘qish.
 * Email, parol va rol chiqmaydi. Yozish yo‘q.
 * Obunachilar — shu foydalanuvchiga user turi bilan yozilgan obunalar.
 */
const loadPublicUser = async (rawId) => {
  const id = String(rawId || '').trim();
  if (!USER_ID_RE.test(id) || !mongoose.Types.ObjectId.isValid(id)) {
    throw notFound('Foydalanuvchi topilmadi');
  }

  const user = await User.findById(id).select(PUBLIC_USER_FIELDS).lean();
  if (!user) {
    throw notFound('Foydalanuvchi topilmadi');
  }
  return user;
};

const getPublicUserCard = async (rawId) => toPublicUser(await loadPublicUser(rawId));

const getPublicProfile = async (rawId, viewerId) => {
  const user = await loadPublicUser(rawId);

  const userId = user._id;
  const [reposts, following, followers] = await Promise.all([
    repostService.listReposts(userId),
    followingService.listFollowing(userId),
    followingService.listUserFollowers(userId),
  ]);

  let hideAvatar = false;
  const viewer = String(viewerId || '').trim();
  if (viewer && viewer !== String(userId)) {
    const { isBlocked } = require('../message/block');
    hideAvatar = await isBlocked(userId, viewer);
  }

  return {
    user: toPublicUser(user, hideAvatar),
    reposts,
    following,
    followers,
    followersCount: followers.length,
  };
};

module.exports = {
  getPublicProfile,
  getPublicUserCard,
};
