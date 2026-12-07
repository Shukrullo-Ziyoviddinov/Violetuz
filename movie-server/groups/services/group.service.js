const mongoose = require('mongoose');
const Group = require('../models/Group.model');
const Following = require('../../models/Following.model');
const User = require('../../models/User.model');
const { ChatConversation } = require('../../message/models');
const {
  normalizeUsername,
  assertUsernameFormat,
  checkVioletUsernameAvailability,
} = require('../../services/channelUsername');
const { badRequest, notFound } = require('../../utils/errors');
const { assertR2MediaUrl } = require('../../utils/assertR2MediaUrl');

const USER_ID_RE = /^[a-f0-9]{24}$/i;

const NAME_MAX = 80;
const MEMBERS_MAX = 256;

const checkGroupUsernameAvailability = (rawUsername, excludeGroupId = null) =>
  checkVioletUsernameAvailability(rawUsername, { excludeGroupId });

const collectMemberIds = async (owner, rawIds) => {
  const ownerKey = String(owner).trim().toLowerCase();
  const seen = new Set([ownerKey]);
  const extras = [];
  const list = Array.isArray(rawIds) ? rawIds : [];
  for (const raw of list) {
    const id = String(raw || '').trim().toLowerCase();
    if (!USER_ID_RE.test(id) || seen.has(id) || !mongoose.Types.ObjectId.isValid(id)) continue;
    seen.add(id);
    extras.push(id);
    if (extras.length >= MEMBERS_MAX - 1) break;
  }
  if (!extras.length) return [owner];
  const found = await User.find({ _id: { $in: extras } }).select('_id').lean();
  if (found.length !== extras.length) {
    throw badRequest('A‘zo topilmadi');
  }
  return [owner, ...extras.map((id) => new mongoose.Types.ObjectId(id))];
};

const createGroup = async ({ ownerId, name, avatar, visibility, username, memberIds }) => {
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

  const members = await collectMemberIds(owner, memberIds);

  const doc = {
    ownerId: owner,
    name: trimmedName,
    avatar: avatarUrl || '',
    visibility: vis,
    members,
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

const toCandidate = (user) => ({
  id: String(user._id),
  name: String(user.name || '').trim(),
  username: String(user.username || '').trim(),
  avatar: String(user.avatar || '').trim(),
});

const addUserId = (ids, raw, me) => {
  const id = String(raw || '').trim().toLowerCase();
  if (!USER_ID_RE.test(id) || id === me || !mongoose.Types.ObjectId.isValid(id)) return;
  ids.add(id);
};

/**
 * Guruhga qo‘shish uchun: men obuna, menga obuna, chatdagi userlar.
 * Kanal / aktyor / artist aralashmaydi. O‘zim chiqmayman.
 */
const listMemberCandidates = async (ownerId) => {
  const me = String(ownerId || '').trim().toLowerCase();
  if (!USER_ID_RE.test(me) || !mongoose.Types.ObjectId.isValid(me)) {
    throw badRequest('Hisob topilmadi');
  }
  const meOid = new mongoose.Types.ObjectId(me);

  const [followingRows, followerRows, conversations] = await Promise.all([
    Following.find({
      type: 'user',
      $or: [{ userId: meOid }, { userId: me }],
    })
      .select('targetId')
      .lean(),
    Following.find({
      type: 'user',
      targetId: { $in: [...new Set([String(ownerId), me])] },
    })
      .select('userId')
      .lean(),
    ChatConversation.find({
      $or: [{ members: meOid }, { members: me }],
    })
      .select('members')
      .lean(),
  ]);

  const ids = new Set();
  followingRows.forEach((row) => addUserId(ids, row.targetId, me));
  followerRows.forEach((row) => addUserId(ids, row.userId, me));
  conversations.forEach((row) => {
    (row.members || []).forEach((member) => addUserId(ids, member, me));
  });

  if (!ids.size) return [];

  const users = await User.find({ _id: { $in: [...ids] } })
    .select('name username avatar')
    .lean();

  return users
    .map(toCandidate)
    .sort((a, b) => a.name.localeCompare(b.name, 'uz', { sensitivity: 'base' }));
};

const listMyGroups = async (ownerId) => {
  const me = String(ownerId || '').trim();
  if (!USER_ID_RE.test(me) || !mongoose.Types.ObjectId.isValid(me)) {
    throw badRequest('Hisob topilmadi');
  }
  const meOid = new mongoose.Types.ObjectId(me);
  const rows = await Group.find({ members: meOid }).sort({ updatedAt: -1, createdAt: -1 });
  return rows.map((row) => row.toPublicJSON());
};

const getGroupForMember = async (userId, groupId) => {
  const me = String(userId || '').trim();
  const id = String(groupId || '').trim();
  if (!USER_ID_RE.test(me) || !mongoose.Types.ObjectId.isValid(me)) {
    throw badRequest('Hisob topilmadi');
  }
  if (!USER_ID_RE.test(id) || !mongoose.Types.ObjectId.isValid(id)) {
    throw notFound('Guruh topilmadi');
  }
  const group = await Group.findOne({
    _id: id,
    members: new mongoose.Types.ObjectId(me),
  });
  if (!group) throw notFound('Guruh topilmadi');

  const memberIds = (group.members || []).map((row) => String(row));
  const users = memberIds.length
    ? await User.find({ _id: { $in: memberIds } }).select('name username avatar').lean()
    : [];
  const byId = new Map(users.map((user) => [String(user._id), user]));

  return {
    ...group.toPublicJSON(),
    members: memberIds.map((memberId) => {
      const user = byId.get(memberId);
      return user
        ? toCandidate(user)
        : { id: memberId, name: '', username: '', avatar: '' };
    }),
  };
};

module.exports = {
  checkGroupUsernameAvailability,
  createGroup,
  listMemberCandidates,
  listMyGroups,
  getGroupForMember,
};
