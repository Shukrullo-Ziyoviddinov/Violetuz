const crypto = require('crypto');
const mongoose = require('mongoose');
const Group = require('../models/Group.model');
const GroupMessage = require('../models/GroupMessage.model');
const Following = require('../../models/Following.model');
const User = require('../../models/User.model');
const { ChatConversation } = require('../../message/models');
const {
  normalizeUsername,
  assertUsernameFormat,
  checkVioletUsernameAvailability,
  isVioletUsernameTaken,
} = require('../../services/channelUsername');
const { badRequest, notFound, createHttpError } = require('../../utils/errors');
const {
  memberKey: banMemberKey,
  activeUntilOf,
  durationUntil,
  durationIdOf,
  joinMemberUpdate,
  nextWriteBans,
  banOf,
  idsOf,
  requireUserOid,
} = require('./group.writeBan');
const { publishGroupWrite, publishGroupAdmins, publishGroupMembers, publishGroupSettings, publishGroupDeleted } = require('../live');
const { dropStoredClips } = require('../../message/clips');
const { dropStoredVideo, dropStoredPhotos } = require('../../message/view');
const { dropStoredVoice } = require('../../message/microphone/voiceStorage');
const { assertR2MediaUrl } = require('../../utils/assertR2MediaUrl');
const r2Service = require('../../services/r2Service');
const { blockMapFor } = require('../../message/block');
const { isOnline } = require('../../presence/live');

const USER_ID_RE = /^[a-f0-9]{24}$/i;
const SECRET_SLUG_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';
const SECRET_SLUG_LEN = 6;

const randomSecretSlug = () => {
  const bytes = crypto.randomBytes(SECRET_SLUG_LEN);
  let slug = '';
  for (let i = 0; i < SECRET_SLUG_LEN; i += 1) {
    slug += SECRET_SLUG_CHARS[bytes[i] % SECRET_SLUG_CHARS.length];
  }
  return slug;
};

const allocateSecretSlug = async (excludeGroupId = null) => {
  for (let attempt = 0; attempt < 16; attempt += 1) {
    const slug = randomSecretSlug();
    const taken = await isVioletUsernameTaken(slug, { excludeGroupId });
    if (!taken) return slug;
  }
  throw badRequest('Guruh yaratilmadi');
};

const NAME_MAX = 80;
const DESC_MAX = 200;
const MEMBERS_MAX = 256;
const ADMIN_TITLE_MAX = 40;
const DEFAULT_ADMIN_TITLE = 'Admin lavozimi';
const ADMIN_RIGHT_KEYS = [
  'deleteMessages',
  'kickMembers',
  'blockMembers',
  'restrictMembers',
  'manageSession',
  'pinMessage',
  'appointAdmins',
  'manageAdmins',
];
const ADMIN_RIGHT_DEFAULTS = {
  deleteMessages: true,
  kickMembers: true,
  blockMembers: true,
  restrictMembers: true,
  manageSession: true,
  pinMessage: false,
  appointAdmins: false,
  manageAdmins: false,
};

const normalizeAdminRights = (raw) => {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const rights = {};
  ADMIN_RIGHT_KEYS.forEach((key) => {
    rights[key] = src[key] === true;
  });
  return rights;
};

const normalizeAdminTitle = (raw) => {
  const title = String(raw || '').trim().slice(0, ADMIN_TITLE_MAX);
  return title || DEFAULT_ADMIN_TITLE;
};

const memberKey = banMemberKey;

const adminTitleMap = (group) => {
  const map = new Map();
  (Array.isArray(group?.admins) ? group.admins : []).forEach((row) => {
    const id = memberKey(row?.userId);
    const title = String(row?.title || '').trim();
    if (id && title) map.set(id, title);
  });
  return map;
};

const checkGroupUsernameAvailability = (rawUsername, excludeGroupId = null) =>
  checkVioletUsernameAvailability(rawUsername, { excludeGroupId });

const dropGroupAvatarFile = async (url) => {
  const key = r2Service.resolveObjectKey(url);
  if (!key || !String(key).startsWith('groups/')) return;
  try {
    await r2Service.deleteObject(key);
  } catch (_err) {
    /* Eski rasm qolishi mumkin. */
  }
};

const publishProfileSettings = (group, row) => {
  const notify = notifyUserIds(group.members);
  try {
    publishGroupSettings(notify, {
      groupId: String(group._id),
      writeAccess: row?.writeAccess,
      allowMedia: row?.allowMedia !== false,
      pinAccess: row?.pinAccess,
      name: row?.name,
      description: row?.description,
      avatar: row?.avatar,
      visibility: row?.visibility,
      username: row?.username,
      secretToken: row?.secretToken || '',
    });
  } catch (_err) {
    /* Profil saqlangan. */
  }
};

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

const createGroup = async ({ ownerId, name, avatar, description, visibility, username, memberIds }) => {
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

  const trimmedDesc = String(description || '').trim();
  if (trimmedDesc.length > DESC_MAX) {
    throw badRequest(`Tavsif ${DESC_MAX} belgidan oshmasin`);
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
    description: trimmedDesc,
    avatar: avatarUrl || '',
    visibility: vis,
    members,
    writeAccess: 'all',
    allowMedia: true,
    pinAccess: 'admins',
  };

  if (vis === 'public') {
    const cleanUsername = normalizeUsername(username);
    assertUsernameFormat(cleanUsername);
    const availability = await checkGroupUsernameAvailability(cleanUsername);
    if (!availability.available) {
      throw badRequest('Bu username band', { field: 'username' });
    }
    doc.username = cleanUsername;
  } else {
    doc.secretToken = await allocateSecretSlug();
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
      if (key === 'secretToken') {
        throw badRequest('Guruh yaratilmadi');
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
      targetId: { $in: idsOf(me) },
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

const inboxPreviewText = (last) => String(
  last?.sticker
    ? 'Stiker'
    : last?.gif
      ? 'GIF'
      : last?.animationId
        ? 'Emoji'
        : last?.groupShare?.name
          ? last.groupShare.name
          : String(last?.contentShare?.title?.uz || last?.contentShare?.title?.ru || '').trim()
            || last?.text
            || (last?.voice?.duration ? 'Ovozli xabar' : last?.photos?.length ? 'Rasm' : last?.clips?.length ? 'Video' : last?.video?.url ? 'Video xabar' : '')
);

const listMyGroups = async (ownerId) => {
  const me = String(ownerId || '').trim();
  if (!USER_ID_RE.test(me) || !mongoose.Types.ObjectId.isValid(me)) {
    throw badRequest('Hisob topilmadi');
  }
  const meOid = new mongoose.Types.ObjectId(me);
  const meIds = idsOf(meOid);
  const rows = await Group.find({
    members: { $in: meIds },
    hiddenFor: { $nin: meIds },
  }).sort({ updatedAt: -1, createdAt: -1 });
  if (!rows.length) return [];
  const ids = rows.map((row) => row._id);
  const [lastRows, unreadRows] = await Promise.all([
    GroupMessage.aggregate([
      { $match: { groupId: { $in: ids } } },
      { $sort: { createdAt: -1, _id: -1 } },
      {
        $group: {
          _id: '$groupId',
          text: { $first: '$text' },
          sticker: { $first: '$sticker' },
          gif: { $first: '$gif' },
          animationId: { $first: '$animationId' },
          photos: { $first: '$photos' },
          clips: { $first: '$clips' },
          voice: { $first: '$voice' },
          video: { $first: '$video' },
          groupShare: { $first: '$groupShare' },
          contentShare: { $first: '$contentShare' },
          createdAt: { $first: '$createdAt' },
        },
      },
    ]),
    GroupMessage.aggregate([
      { $match: { groupId: { $in: ids }, senderId: { $ne: meOid } } },
      {
        $lookup: {
          from: 'groups',
          localField: 'groupId',
          foreignField: '_id',
          as: 'g',
        },
      },
      { $unwind: '$g' },
      {
        $addFields: {
          readAt: {
            $let: {
              vars: {
                hit: {
                  $first: {
                    $filter: {
                      input: { $ifNull: ['$g.reads', []] },
                      as: 'r',
                      cond: { $eq: ['$$r.userId', meOid] },
                    },
                  },
                },
              },
              in: '$$hit.at',
            },
          },
        },
      },
      {
        $match: {
          $expr: {
            $or: [
              { $eq: [{ $ifNull: ['$readAt', null] }, null] },
              { $gt: ['$createdAt', '$readAt'] },
            ],
          },
        },
      },
      { $group: { _id: '$groupId', count: { $sum: 1 } } },
    ]),
  ]);
  const lastById = new Map(lastRows.map((row) => [String(row._id), row]));
  const unreadById = new Map(unreadRows.map((row) => [String(row._id), row.count]));
  return rows
    .map((row) => {
      const last = lastById.get(String(row._id));
      return {
        ...row.toPublicJSON({ includeSecret: true }),
        text: inboxPreviewText(last),
        lastAt: last?.createdAt || row.updatedAt || row.createdAt,
        unread: unreadById.get(String(row._id)) || 0,
      };
    })
    .sort((left, right) => new Date(right.lastAt || 0) - new Date(left.lastAt || 0));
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
    members: { $in: idsOf(me) },
  });
  if (!group) throw notFound('Guruh topilmadi');

  const memberIds = (group.members || []).map((row) => String(row));
  const bannedIds = isGroupStaffActor(group, me) ? [...blockedSetOf(group)] : [];
  const userQueryIds = [...new Set([...memberIds, ...bannedIds].filter(Boolean))];
  const [users, { blockedMe }] = await Promise.all([
    userQueryIds.length
      ? User.find({ _id: { $in: userQueryIds } }).select('name username avatar').lean()
      : Promise.resolve([]),
    blockMapFor(me),
  ]);
  const byId = new Map(users.map((user) => [String(user._id), user]));
  const titles = adminTitleMap(group);

  return {
    ...group.toPublicJSON({ includeSecret: true }),
    members: memberIds.map((memberId) => {
      const user = byId.get(memberId);
      const person = user
        ? toCandidate(user)
        : { id: memberId, name: '', username: '', avatar: '' };
      const key = String(memberId).trim().toLowerCase();
      const online = isOnline(key);
      const adminTitle = titles.get(key) || '';
      const writeUntil = activeUntilOf(group, key);
      const writeDuration = durationIdOf(banOf(group, key));
      const extra = {
        ...(adminTitle ? { adminTitle } : {}),
        ...(writeUntil ? { writeUntil } : {}),
        ...(writeDuration ? { writeDuration } : {}),
      };
      if (blockedMe.has(key)) {
        return { ...person, ...extra, blockedMe: true, online };
      }
      if (online) return { ...person, ...extra, online: true };
      return Object.keys(extra).length ? { ...person, ...extra } : person;
    }),
    writeRestrictedUntil: activeUntilOf(group, me),
    joined: true,
    ...(bannedIds.length || isGroupStaffActor(group, me)
      ? {
        blockedUsers: bannedIds.map((id) => {
          const user = byId.get(id);
          return user
            ? toCandidate(user)
            : { id, name: '', username: '', avatar: '' };
        }),
      }
      : {}),
  };
};

const guestMembersOf = async (group) => {
  const memberIds = (group.members || []).map((row) => String(row || '').trim()).filter(Boolean);
  if (!memberIds.length) return [];
  const users = await User.find({ _id: { $in: memberIds } }).select('name username avatar').lean();
  const byId = new Map(users.map((user) => [String(user._id), user]));
  const titles = adminTitleMap(group);
  return memberIds.map((memberId) => {
    const user = byId.get(memberId);
    const person = user
      ? toCandidate(user)
      : { id: memberId, name: '', username: '', avatar: '' };
    const key = memberKey(memberId);
    const online = isOnline(key);
    const adminTitle = titles.get(key) || '';
    if (adminTitle && online) return { ...person, adminTitle, online: true };
    if (adminTitle) return { ...person, adminTitle };
    if (online) return { ...person, online: true };
    return person;
  });
};

const toGuestGroup = async (group, { includeSecret = false } = {}) => {
  const payload = {
    id: String(group._id),
    ownerId: String(group.ownerId || ''),
    name: group.name,
    description: group.description || '',
    avatar: group.avatar || '',
    visibility: group.visibility,
    username: group.visibility === 'public' ? (group.username || '') : '',
    memberCount: Array.isArray(group.members) ? group.members.length : 0,
    members: await guestMembersOf(group),
    joined: false,
  };
  if (includeSecret && group.visibility === 'secret' && group.secretToken) {
    payload.secretToken = String(group.secretToken);
  }
  return payload;
};

const listOwnedGroups = async (userId) => {
  const me = memberKey(userId);
  if (!USER_ID_RE.test(me) || !mongoose.Types.ObjectId.isValid(me)) {
    throw badRequest('Hisob topilmadi');
  }
  const meOid = new mongoose.Types.ObjectId(me);
  const rows = await Group.find({ ownerId: meOid }).sort({ updatedAt: -1, createdAt: -1 });
  return rows.map((row) => {
    const payload = row.toPublicJSON({ includeSecret: true });
    const joined = (row.members || []).some((id) => memberKey(id) === me);
    return { ...payload, joined };
  });
};

const findGroupBySlug = async (raw) => {
  const slug = String(raw || '').trim().replace(/^@+/, '').toLowerCase();
  if (!slug || slug.length < 3 || slug.length > 30) return null;
  return Group.findOne({
    $or: [
      { visibility: 'public', usernameNormalized: slug },
      { visibility: 'secret', secretToken: slug },
    ],
  });
};

const assertGroupVisit = async (userId, groupId) => {
  const gid = memberKey(groupId);
  if (!USER_ID_RE.test(gid) || !mongoose.Types.ObjectId.isValid(gid)) {
    throw notFound('Guruh topilmadi');
  }
  const group = await Group.findById(gid).select('blockedUsers').lean();
  if (!group) throw notFound('Guruh topilmadi');
  const me = memberKey(userId);
  if (me && blockedSetOf(group).has(me)) {
    throw createHttpError(403, 'Siz bu guruhda bloklangansiz', { code: 'GROUP_BLOCKED' });
  }
  return { ok: true };
};

const lookupGroupBySlug = async (userId, raw) => {
  const group = await findGroupBySlug(raw);
  if (!group) throw notFound('Guruh topilmadi');
  const me = memberKey(userId);
  if (me && blockedSetOf(group).has(me)) {
    throw createHttpError(403, 'Siz bu guruhda bloklangansiz', { code: 'GROUP_BLOCKED' });
  }
  const isMember = Boolean(me) && (group.members || []).some((row) => memberKey(row) === me);
  if (isMember) return getGroupForMember(me, String(group._id));
  return toGuestGroup(group);
};

const getGroupForViewer = async (userId, groupId) => {
  const me = memberKey(userId);
  if (me && USER_ID_RE.test(me) && mongoose.Types.ObjectId.isValid(me)) {
    try {
      return await getGroupForMember(me, groupId);
    } catch (err) {
      if (err?.status !== 404) throw err;
    }
  }
  const id = String(groupId || '').trim();
  if (!USER_ID_RE.test(id) || !mongoose.Types.ObjectId.isValid(id)) {
    throw notFound('Guruh topilmadi');
  }
  const group = await Group.findById(id)
    .select('ownerId name description avatar visibility username secretToken members admins blockedUsers')
    .lean();
  if (!group) throw notFound('Guruh topilmadi');
  const isOwner = memberKey(group.ownerId) === me;
  if (group.visibility !== 'public' && !isOwner) throw notFound('Guruh topilmadi');
  if (me && blockedSetOf(group).has(me)) {
    throw createHttpError(403, 'Siz bu guruhda bloklangansiz', { code: 'GROUP_BLOCKED' });
  }
  return toGuestGroup(group, { includeSecret: isOwner });
};

const joinGroupBySlug = async (userId, raw) => {
  const me = memberKey(userId);
  if (!USER_ID_RE.test(me) || !mongoose.Types.ObjectId.isValid(me)) {
    throw badRequest('Hisob topilmadi');
  }
  const group = await findGroupBySlug(raw);
  if (!group) throw notFound('Guruh topilmadi');
  if (blockedSetOf(group).has(me)) {
    throw createHttpError(403, 'Siz bu guruhda bloklangansiz', { code: 'GROUP_BLOCKED' });
  }
  const current = (group.members || []).map((row) => memberKey(row));
  const was = current.includes(me);
  if (!was && current.length >= MEMBERS_MAX) {
    throw badRequest('Guruh to‘la');
  }
  const meOid = new mongoose.Types.ObjectId(me);
  await Group.updateOne({ _id: group._id }, joinMemberUpdate(meOid));
  const row = await getGroupForMember(me, String(group._id));
  if (!was) {
    const notify = notifyUserIds([...current, me]);
    try {
      publishGroupMembers(notify, { groupId: String(group._id), addedUserIds: [me] });
    } catch (_err) {
      /* A’zo saqlangan. */
    }
  }
  return row;
};

const notifyUserIds = (rows) => {
  const ids = [];
  const seen = new Set();
  (Array.isArray(rows) ? rows : []).forEach((row) => {
    const id = memberKey(row?._id || row?.userId || row);
    if (!id || seen.has(id)) return;
    seen.add(id);
    ids.push(id);
  });
  return ids;
};

const lastAdminRights = (group, userId) => {
  const id = memberKey(userId);
  const rows = Array.isArray(group?.admins) ? group.admins : [];
  const hit = [...rows].reverse().find((row) => memberKey(row?.userId) === id);
  if (!hit) return normalizeAdminRights({});
  const raw = hit.rights && typeof hit.rights === 'object' && !Array.isArray(hit.rights)
    ? hit.rights
    : {};
  const stored = typeof raw.toObject === 'function' ? raw.toObject() : raw;
  const rights = normalizeAdminRights(stored);
  ADMIN_RIGHT_KEYS.forEach((key) => {
    if (stored[key] === true || stored[key] === false) return;
    rights[key] = ADMIN_RIGHT_DEFAULTS[key] === true;
  });
  return rights;
};

const canRestrictMember = (group, me) => {
  if (memberKey(group?.ownerId) === me) return true;
  return lastAdminRights(group, me).restrictMembers === true;
};

const canKickMember = (group, me) => {
  if (memberKey(group?.ownerId) === me) return true;
  return lastAdminRights(group, me).kickMembers === true;
};

const canBlockMember = (group, me) => {
  if (memberKey(group?.ownerId) === me) return true;
  return lastAdminRights(group, me).blockMembers === true;
};

const isGroupStaffActor = (group, me) => {
  if (memberKey(group?.ownerId) === me) return true;
  return (Array.isArray(group?.admins) ? group.admins : []).some(
    (row) => memberKey(row?.userId) === me
  );
};

const blockedSetOf = (group) => {
  const set = new Set();
  (Array.isArray(group?.blockedUsers) ? group.blockedUsers : []).forEach((row) => {
    const id = memberKey(row?._id || row?.userId || row);
    if (id) set.add(id);
  });
  return set;
};

const canAppointAdmin = (group, me) => {
  if (memberKey(group?.ownerId) === me) return true;
  return lastAdminRights(group, me).appointAdmins === true;
};

const canManageAdmins = (group, me) => {
  if (memberKey(group?.ownerId) === me) return true;
  return lastAdminRights(group, me).manageAdmins === true;
};

const rightsForAppoint = (group, me, raw) => {
  const next = normalizeAdminRights(raw);
  if (memberKey(group?.ownerId) !== me) next.manageAdmins = false;
  return next;
};

const assertActBelow = (group, me, target, messages = {}) => {
  if (memberKey(group.ownerId) === target) {
    throw badRequest(messages.owner || 'Guruh egasiga amal qilib bo‘lmaydi');
  }
  const owner = memberKey(group.ownerId);
  const adminSet = new Set(
    (Array.isArray(group.admins) ? group.admins : []).map((row) => memberKey(row?.userId))
  );
  const meStaff = me === owner || adminSet.has(me);
  const targetAdmin = adminSet.has(target);
  if (me !== owner && (!meStaff || targetAdmin)) {
    throw createHttpError(403, messages.forbidden || 'Bu a’zoga amal qilib bo‘lmaydi');
  }
};

const restrictWrite = async (actorId, groupId, { userId, duration } = {}) => {
  const me = memberKey(actorId);
  const gid = memberKey(groupId);
  const target = memberKey(userId);
  if (!USER_ID_RE.test(me) || !mongoose.Types.ObjectId.isValid(me)) {
    throw badRequest('Hisob topilmadi');
  }
  if (!USER_ID_RE.test(gid) || !mongoose.Types.ObjectId.isValid(gid)) {
    throw notFound('Guruh topilmadi');
  }
  const targetOid = requireUserOid(target, 'A’zo topilmadi');
  if (me === target) {
    throw badRequest('O‘zingizga taqiq qo‘ya olmaysiz');
  }

  const group = await Group.findOne({
    _id: gid,
    members: { $in: idsOf(me) },
  });
  if (!group) throw notFound('Guruh topilmadi');
  if (!canRestrictMember(group, me)) {
    throw createHttpError(403, 'Yozishni cheklash huquqi yo‘q');
  }
  assertActBelow(group, me, target, {
    owner: 'Guruh egasiga taqiq qo‘yib bo‘lmaydi',
    forbidden: 'Bu a’zoga taqiq qo‘yib bo‘lmaydi',
  });

  const next = durationUntil(duration);
  const isMember = (group.members || []).some((row) => memberKey(row) === target);
  if (!next.clear && !isMember) {
    throw badRequest('Bu odam guruhda yo‘q');
  }
  if (next.clear && !banOf(group, target)) {
    throw badRequest('Taqiq yo‘q');
  }

  await Group.updateOne(
    { _id: group._id },
    { $set: { writeBans: nextWriteBans(group.writeBans, targetOid, next) } }
  );

  const until = next.clear ? '' : (next.until ? next.until.toISOString() : 'forever');
  const notify = (group.members || []).map((row) => String(row));
  if (!notify.some((id) => memberKey(id) === target)) notify.push(target);
  try {
    publishGroupWrite(notify, {
      groupId: gid,
      userId: target,
      until,
      duration: next.clear ? '' : (next.duration || ''),
      off: next.clear === true,
    });
  } catch (_err) {
    /* Taqiq saqlangan. */
  }
  return getGroupForMember(me, gid);
};

const kickMember = async (actorId, groupId, { userId } = {}) => {
  const me = memberKey(actorId);
  const gid = memberKey(groupId);
  const target = memberKey(userId);
  if (!USER_ID_RE.test(me) || !mongoose.Types.ObjectId.isValid(me)) {
    throw badRequest('Hisob topilmadi');
  }
  if (!USER_ID_RE.test(gid) || !mongoose.Types.ObjectId.isValid(gid)) {
    throw notFound('Guruh topilmadi');
  }
  const targetOid = requireUserOid(target, 'A’zo topilmadi');
  if (me === target) {
    throw badRequest('O‘zingizni chiqara olmaysiz');
  }

  const group = await Group.findOne({
    _id: gid,
    members: { $in: idsOf(me) },
  });
  if (!group) throw notFound('Guruh topilmadi');
  if (memberKey(group.ownerId) === target) {
    throw badRequest('Guruh egasini chiqarib bo‘lmaydi');
  }
  const owner = memberKey(group.ownerId) === me;
  const adminSet = new Set(
    (Array.isArray(group.admins) ? group.admins : []).map((row) => memberKey(row?.userId))
  );
  const targetAdmin = adminSet.has(target);
  if (targetAdmin) {
    if (!canManageAdmins(group, me)) {
      throw createHttpError(403, 'Adminlarni chiqarish huquqi yo‘q');
    }
    if (!owner && lastAdminRights(group, target).manageAdmins === true) {
      throw createHttpError(403, 'Bu adminni chiqarib bo‘lmaydi');
    }
  } else {
    if (!canKickMember(group, me)) {
      throw createHttpError(403, 'A’zolarni chiqarish huquqi yo‘q');
    }
    assertActBelow(group, me, target, {
      owner: 'Guruh egasini chiqarib bo‘lmaydi',
      forbidden: 'Bu a’zoni chiqarib bo‘lmaydi',
    });
  }

  const isMember = (group.members || []).some((row) => memberKey(row) === target);
  if (!isMember) {
    throw badRequest('Bu odam guruhda yo‘q');
  }

  const targetIds = idsOf(targetOid);
  await Group.updateOne(
    { _id: group._id },
    {
      $pull: {
        members: { $in: targetIds },
        reads: { userId: { $in: targetIds } },
        admins: { userId: { $in: targetIds } },
      },
      $addToSet: { hiddenFor: targetOid },
    }
  );

  const notify = notifyUserIds(group.members);
  if (!notify.includes(target)) notify.push(target);
  try {
    publishGroupMembers(notify, { groupId: gid, removedUserId: target });
  } catch (_err) {
    /* Chiqarilgan. */
  }
  return getGroupForMember(me, gid);
};

const blockMember = async (actorId, groupId, { userId } = {}) => {
  const me = memberKey(actorId);
  const gid = memberKey(groupId);
  const target = memberKey(userId);
  if (!USER_ID_RE.test(me) || !mongoose.Types.ObjectId.isValid(me)) {
    throw badRequest('Hisob topilmadi');
  }
  if (!USER_ID_RE.test(gid) || !mongoose.Types.ObjectId.isValid(gid)) {
    throw notFound('Guruh topilmadi');
  }
  const targetOid = requireUserOid(target, 'A’zo topilmadi');
  if (me === target) {
    throw badRequest('O‘zingizni bloklay olmaysiz');
  }

  const group = await Group.findOne({
    _id: gid,
    members: { $in: idsOf(me) },
  });
  if (!group) throw notFound('Guruh topilmadi');
  if (memberKey(group.ownerId) === target) {
    throw badRequest('Guruh egasini bloklab bo‘lmaydi');
  }
  const owner = memberKey(group.ownerId) === me;
  const adminSet = new Set(
    (Array.isArray(group.admins) ? group.admins : []).map((row) => memberKey(row?.userId))
  );
  if (!canBlockMember(group, me)) {
    throw createHttpError(403, 'A’zolarni bloklash huquqi yo‘q');
  }
  const targetAdmin = adminSet.has(target);
  if (targetAdmin) {
    if (!canManageAdmins(group, me)) {
      throw createHttpError(403, 'Adminlarni bloklash huquqi yo‘q');
    }
    if (!owner && lastAdminRights(group, target).manageAdmins === true) {
      throw createHttpError(403, 'Bu adminni bloklab bo‘lmaydi');
    }
  } else {
    assertActBelow(group, me, target, {
      owner: 'Guruh egasini bloklab bo‘lmaydi',
      forbidden: 'Bu a’zoni bloklab bo‘lmaydi',
    });
  }

  const isMember = (group.members || []).some((row) => memberKey(row) === target);
  if (!isMember && blockedSetOf(group).has(target)) {
    return getGroupForMember(me, gid);
  }
  if (!isMember) {
    throw badRequest('Bu odam guruhda yo‘q');
  }

  const targetIds = idsOf(targetOid);
  await Group.updateOne(
    { _id: group._id },
    {
      $pull: {
        members: { $in: targetIds },
        reads: { userId: { $in: targetIds } },
        admins: { userId: { $in: targetIds } },
      },
      $addToSet: { hiddenFor: targetOid, blockedUsers: targetOid },
    }
  );

  const notify = notifyUserIds(group.members);
  if (!notify.includes(target)) notify.push(target);
  try {
    publishGroupMembers(notify, { groupId: gid, removedUserId: target });
  } catch (_err) {
    /* Bloklangan. */
  }
  return getGroupForMember(me, gid);
};

const unblockMember = async (actorId, groupId, { userId } = {}) => {
  const me = memberKey(actorId);
  const gid = memberKey(groupId);
  const target = memberKey(userId);
  if (!USER_ID_RE.test(me) || !mongoose.Types.ObjectId.isValid(me)) {
    throw badRequest('Hisob topilmadi');
  }
  if (!USER_ID_RE.test(gid) || !mongoose.Types.ObjectId.isValid(gid)) {
    throw notFound('Guruh topilmadi');
  }
  const targetOid = requireUserOid(target, 'Foydalanuvchi topilmadi');
  const group = await Group.findOne({
    _id: gid,
    members: { $in: idsOf(me) },
  });
  if (!group) throw notFound('Guruh topilmadi');
  if (!canBlockMember(group, me)) {
    throw createHttpError(403, 'A’zolarni bloklash huquqi yo‘q');
  }
  await Group.updateOne(
    { _id: group._id },
    { $pull: { blockedUsers: { $in: idsOf(targetOid) } } }
  );
  return getGroupForMember(me, gid);
};

const appointAdmin = async (actorId, groupId, { userId, title, rights } = {}) => {
  const me = memberKey(actorId);
  const gid = memberKey(groupId);
  const target = memberKey(userId);
  if (!USER_ID_RE.test(me) || !mongoose.Types.ObjectId.isValid(me)) {
    throw badRequest('Hisob topilmadi');
  }
  if (!USER_ID_RE.test(gid) || !mongoose.Types.ObjectId.isValid(gid)) {
    throw notFound('Guruh topilmadi');
  }
  if (!USER_ID_RE.test(target) || !mongoose.Types.ObjectId.isValid(target)) {
    throw badRequest('A’zo topilmadi');
  }
  if (me === target) {
    throw badRequest('O‘zingizni admin qila olmaysiz');
  }

  const group = await Group.findOne({
    _id: gid,
    members: { $in: idsOf(me) },
  });
  if (!group) throw notFound('Guruh topilmadi');
  if (memberKey(group.ownerId) === target) {
    throw badRequest('Guruh egasi allaqachon egasi');
  }
  const owner = memberKey(group.ownerId) === me;
  const adminSet = new Set(
    (Array.isArray(group.admins) ? group.admins : []).map((row) => memberKey(row?.userId))
  );
  const targetAdmin = adminSet.has(target);
  if (targetAdmin) {
    if (!canManageAdmins(group, me)) {
      throw createHttpError(403, 'Adminlarni boshqarish huquqi yo‘q');
    }
    if (!owner && lastAdminRights(group, target).manageAdmins === true) {
      throw createHttpError(403, 'Bu adminni boshqarib bo‘lmaydi');
    }
  } else if (!canAppointAdmin(group, me)) {
    throw createHttpError(403, 'Admin tayinlash huquqi yo‘q');
  } else if (!owner) {
    assertActBelow(group, me, target, {
      owner: 'Guruh egasini admin qilib bo‘lmaydi',
      forbidden: 'Bu a’zoni admin qilib bo‘lmaydi',
    });
  }

  const memberIds = (group.members || []).map((row) => memberKey(row));
  if (!memberIds.includes(target)) {
    throw badRequest('Bu odam guruhda yo‘q');
  }

  const titleNext = normalizeAdminTitle(title);
  const rightsNext = rightsForAppoint(group, me, rights);
  const targetOid = new mongoose.Types.ObjectId(target);
  const adminsNext = (Array.isArray(group.admins) ? group.admins : [])
    .filter((row) => memberKey(row?.userId) !== target)
    .map((row) => ({
      userId: row.userId,
      title: row.title,
      rights: row.rights,
    }));
  adminsNext.push({
    userId: targetOid,
    title: titleNext,
    rights: rightsNext,
  });
  await Group.updateOne({ _id: group._id }, { $set: { admins: adminsNext } });
  const row = await getGroupForMember(me, gid);
  const notify = (group.members || []).map((member) => String(member));
  try {
    publishGroupAdmins(notify, {
      groupId: gid,
      adminIds: row.adminIds,
      admins: row.admins,
    });
  } catch (_err) {
    /* Huquq saqlangan. */
  }
  return row;
};

const addMembersToGroup = async (actorId, groupId, memberIds) => {
  const me = memberKey(actorId);
  const gid = memberKey(groupId);
  if (!USER_ID_RE.test(me) || !mongoose.Types.ObjectId.isValid(me)) {
    throw badRequest('Hisob topilmadi');
  }
  if (!USER_ID_RE.test(gid) || !mongoose.Types.ObjectId.isValid(gid)) {
    throw notFound('Guruh topilmadi');
  }
  const group = await Group.findById(gid);
  if (!group) throw notFound('Guruh topilmadi');
  if (blockedSetOf(group).has(me)) {
    throw createHttpError(403, 'Siz bu guruhda bloklangansiz', { code: 'GROUP_BLOCKED' });
  }
  const joined = (group.members || []).some((row) => memberKey(row) === me);
  const owner = memberKey(group.ownerId) === me;
  if (!joined && group.visibility !== 'public' && !owner) {
    throw notFound('Guruh topilmadi');
  }

  const current = new Set((group.members || []).map((row) => memberKey(row)));
  const want = [];
  const seen = new Set();
  const list = Array.isArray(memberIds) ? memberIds : [];
  for (const raw of list) {
    const id = memberKey(raw);
    if (!USER_ID_RE.test(id) || !mongoose.Types.ObjectId.isValid(id) || id === me) continue;
    if (seen.has(id) || current.has(id) || blockedSetOf(group).has(id)) continue;
    if (current.size + want.length >= MEMBERS_MAX) break;
    seen.add(id);
    want.push(id);
  }
  if (!want.length) {
    throw badRequest('Yangi a’zo tanlanmadi');
  }
  const found = await User.find({ _id: { $in: want } }).select('_id').lean();
  if (found.length !== want.length) {
    throw badRequest('A’zo topilmadi');
  }
  const oids = want.map((id) => new mongoose.Types.ObjectId(id));
  const hiddenPull = oids.flatMap((oid) => idsOf(oid));
  await Group.updateOne(
    { _id: group._id },
    {
      $addToSet: { members: { $each: oids } },
      $pull: { hiddenFor: { $in: hiddenPull } },
    }
  );
  const row = joined
    ? await getGroupForMember(me, gid)
    : await getGroupForViewer(me, gid);
  const notify = notifyUserIds([...current, ...want]);
  try {
    publishGroupMembers(notify, { groupId: gid, addedUserIds: want });
  } catch (_err) {
    /* A’zolar saqlangan. */
  }
  return row;
};

const setGroupWriteAccess = async (actorId, groupId, rawAccess) => {
  const me = memberKey(actorId);
  const gid = memberKey(groupId);
  if (!USER_ID_RE.test(me) || !mongoose.Types.ObjectId.isValid(me)) {
    throw badRequest('Hisob topilmadi');
  }
  if (!USER_ID_RE.test(gid) || !mongoose.Types.ObjectId.isValid(gid)) {
    throw notFound('Guruh topilmadi');
  }
  const group = await Group.findOne({
    _id: gid,
    members: { $in: idsOf(me) },
  });
  if (!group) throw notFound('Guruh topilmadi');
  const owner = memberKey(group.ownerId) === me;
  const admin = (Array.isArray(group.admins) ? group.admins : []).some(
    (row) => memberKey(row?.userId) === me
  );
  if (!owner && !admin) {
    throw createHttpError(403, 'Sozlama huquqi yo‘q');
  }
  const access = String(rawAccess || '').trim().toLowerCase();
  if (access !== 'all' && access !== 'admins' && access !== 'none') {
    throw badRequest('Sozlama noto‘g‘ri');
  }
  await Group.updateOne({ _id: group._id }, { $set: { writeAccess: access } });
  const row = await getGroupForMember(me, gid);
  const notify = notifyUserIds(group.members);
  try {
    publishGroupSettings(notify, {
      groupId: gid,
      writeAccess: access,
      allowMedia: row?.allowMedia !== false,
      pinAccess: row?.pinAccess,
    });
  } catch (_err) {
    /* Sozlama saqlangan. */
  }
  return row;
};

const setGroupAllowMedia = async (actorId, groupId, rawAllow) => {
  const me = memberKey(actorId);
  const gid = memberKey(groupId);
  if (!USER_ID_RE.test(me) || !mongoose.Types.ObjectId.isValid(me)) {
    throw badRequest('Hisob topilmadi');
  }
  if (!USER_ID_RE.test(gid) || !mongoose.Types.ObjectId.isValid(gid)) {
    throw notFound('Guruh topilmadi');
  }
  const group = await Group.findOne({
    _id: gid,
    members: { $in: idsOf(me) },
  });
  if (!group) throw notFound('Guruh topilmadi');
  const owner = memberKey(group.ownerId) === me;
  const admin = (Array.isArray(group.admins) ? group.admins : []).some(
    (row) => memberKey(row?.userId) === me
  );
  if (!owner && !admin) {
    throw createHttpError(403, 'Sozlama huquqi yo‘q');
  }
  if (rawAllow !== true && rawAllow !== false) {
    throw badRequest('Sozlama noto‘g‘ri');
  }
  const allowMedia = rawAllow === true;
  await Group.updateOne({ _id: group._id }, { $set: { allowMedia } });
  const row = await getGroupForMember(me, gid);
  const notify = notifyUserIds(group.members);
  try {
    publishGroupSettings(notify, {
      groupId: gid,
      writeAccess: row?.writeAccess,
      allowMedia,
      pinAccess: row?.pinAccess,
    });
  } catch (_err) {
    /* Sozlama saqlangan. */
  }
  return row;
};

const setGroupPinAccess = async (actorId, groupId, rawAccess) => {
  const me = memberKey(actorId);
  const gid = memberKey(groupId);
  if (!USER_ID_RE.test(me) || !mongoose.Types.ObjectId.isValid(me)) {
    throw badRequest('Hisob topilmadi');
  }
  if (!USER_ID_RE.test(gid) || !mongoose.Types.ObjectId.isValid(gid)) {
    throw notFound('Guruh topilmadi');
  }
  const group = await Group.findOne({
    _id: gid,
    members: { $in: idsOf(me) },
  });
  if (!group) throw notFound('Guruh topilmadi');
  const owner = memberKey(group.ownerId) === me;
  const admin = (Array.isArray(group.admins) ? group.admins : []).some(
    (row) => memberKey(row?.userId) === me
  );
  if (!owner && !admin) {
    throw createHttpError(403, 'Sozlama huquqi yo‘q');
  }
  const access = String(rawAccess || '').trim().toLowerCase();
  if (access !== 'all' && access !== 'admins') {
    throw badRequest('Sozlama noto‘g‘ri');
  }
  await Group.updateOne({ _id: group._id }, { $set: { pinAccess: access } });
  const row = await getGroupForMember(me, gid);
  const notify = notifyUserIds(group.members);
  try {
    publishGroupSettings(notify, {
      groupId: gid,
      writeAccess: row?.writeAccess,
      allowMedia: row?.allowMedia !== false,
      pinAccess: access,
    });
  } catch (_err) {
    /* Sozlama saqlangan. */
  }
  return row;
};

const dropGroupMessageFiles = async (row) => {
  try { await dropStoredVideo(row?.video); } catch (_err) { /* davom */ }
  try { await dropStoredPhotos(row?.photos); } catch (_err) { /* davom */ }
  try { await dropStoredClips(row?.clips); } catch (_err) { /* davom */ }
  try { await dropStoredVideo(row?.replyTo?.video); } catch (_err) { /* davom */ }
  try { await dropStoredClips(row?.replyTo?.clips); } catch (_err) { /* davom */ }
  const replyPhoto = row?.replyTo?.photo;
  if (replyPhoto) {
    try { await dropStoredPhotos([replyPhoto]); } catch (_err) { /* davom */ }
  }
  if (row?.voice?.url || row?.voice?.duration) {
    try { await dropStoredVoice(row.voice, String(row._id)); } catch (_err) { /* davom */ }
  }
};

const wipeGroupMessagesOnce = async (gid) => {
  const rows = await GroupMessage.find({ groupId: gid })
    .select('_id photos clips video voice replyTo')
    .lean();
  if (!rows.length) return 0;
  for (let i = 0; i < rows.length; i += 8) {
    await Promise.all(rows.slice(i, i + 8).map((row) => dropGroupMessageFiles(row)));
  }
  await GroupMessage.deleteMany({
    groupId: gid,
    _id: { $in: rows.map((row) => row._id) },
  });
  return rows.length;
};

const deleteGroupForever = async (actorId, groupId) => {
  const me = memberKey(actorId);
  const gid = memberKey(groupId);
  if (!USER_ID_RE.test(me) || !mongoose.Types.ObjectId.isValid(me)) {
    throw badRequest('Hisob topilmadi');
  }
  if (!USER_ID_RE.test(gid) || !mongoose.Types.ObjectId.isValid(gid)) {
    throw notFound('Guruh topilmadi');
  }
  const group = await Group.findById(gid);
  if (!group) throw notFound('Guruh topilmadi');
  if (memberKey(group.ownerId) !== me) {
    throw createHttpError(403, 'Guruhni faqat egasi o‘chira oladi');
  }

  const notify = notifyUserIds([...(group.members || []), group.ownerId]);
  const avatar = group.avatar;
  for (let pass = 0; pass < 6; pass += 1) {
    const n = await wipeGroupMessagesOnce(gid);
    if (!n) break;
  }
  await Group.deleteOne({ _id: gid });
  await wipeGroupMessagesOnce(gid);
  await dropGroupAvatarFile(avatar);
  try {
    publishGroupDeleted(notify, gid);
  } catch (_err) {
    /* Guruh o‘chirilgan. */
  }
  return { ok: true, id: gid };
};

const hideGroupForMe = async (userId, groupId) => {
  const me = memberKey(userId);
  const id = memberKey(groupId);
  if (!USER_ID_RE.test(me) || !mongoose.Types.ObjectId.isValid(me)) {
    throw badRequest('Hisob topilmadi');
  }
  if (!USER_ID_RE.test(id) || !mongoose.Types.ObjectId.isValid(id)) {
    throw notFound('Guruh topilmadi');
  }
  const meOid = new mongoose.Types.ObjectId(me);
  const meIds = idsOf(meOid);
  const group = await Group.findOne({ _id: id, members: { $in: meIds } }).select('_id members').lean();
  if (!group) throw notFound('Guruh topilmadi');
  const notify = notifyUserIds(group.members);
  await Group.updateOne(
    { _id: group._id },
    {
      $pull: {
        members: { $in: meIds },
        reads: { userId: { $in: meIds } },
        admins: { userId: { $in: meIds } },
      },
      $addToSet: { hiddenFor: meOid },
    }
  );
  try {
    publishGroupMembers(notify, { groupId: id, removedUserId: me });
  } catch (_err) {
    /* Chiqilgan. */
  }
  return { id: String(group._id), hidden: true };
};

const updateGroupProfile = async (actorId, groupId, payload = {}) => {
  const me = memberKey(actorId);
  const gid = memberKey(groupId);
  if (!USER_ID_RE.test(me) || !mongoose.Types.ObjectId.isValid(me)) {
    throw badRequest('Hisob topilmadi');
  }
  if (!USER_ID_RE.test(gid) || !mongoose.Types.ObjectId.isValid(gid)) {
    throw notFound('Guruh topilmadi');
  }
  const group = await Group.findOne({
    _id: gid,
    members: { $in: idsOf(me) },
  });
  if (!group) throw notFound('Guruh topilmadi');
  if (memberKey(group.ownerId) !== me) {
    throw createHttpError(403, 'Guruhni faqat egasi o‘zgartira oladi');
  }

  const rotateOnly = payload.rotateSecret === true
    && payload.name === undefined
    && payload.description === undefined
    && payload.visibility === undefined
    && payload.username === undefined
    && payload.avatar === undefined;

  if (rotateOnly) {
    if (group.visibility !== 'secret') {
      throw badRequest('Faqat maxfiy guruh havolasi yangilanadi');
    }
    group.secretToken = await allocateSecretSlug(group._id);
    await group.save();
    const row = await getGroupForMember(me, gid);
    publishProfileSettings(group, row);
    return row;
  }

  const trimmedName = String(payload.name != null ? payload.name : group.name || '').trim();
  if (!trimmedName) throw badRequest('Guruh nomi majburiy');
  if (trimmedName.length > NAME_MAX) {
    throw badRequest(`Guruh nomi ${NAME_MAX} belgidan oshmasin`);
  }
  const trimmedDesc = String(
    payload.description != null ? payload.description : group.description || ''
  ).trim();
  if (trimmedDesc.length > DESC_MAX) {
    throw badRequest(`Tavsif ${DESC_MAX} belgidan oshmasin`);
  }

  const visRaw = payload.visibility != null ? payload.visibility : group.visibility;
  const vis = String(visRaw || 'secret').trim() === 'public' ? 'public' : 'secret';
  const wasPublic = group.visibility === 'public';

  let nextAvatar = group.avatar || '';
  let oldAvatar = '';
  if (payload.avatar !== undefined) {
    const avatarUrl = assertR2MediaUrl(payload.avatar, {
      field: 'avatar',
      allowEmpty: true,
      allowLegacyRelative: false,
      requirePrefix: 'groups/',
    });
    nextAvatar = avatarUrl || '';
    if (nextAvatar !== String(group.avatar || '')) {
      oldAvatar = String(group.avatar || '');
    }
  }

  group.name = trimmedName;
  group.description = trimmedDesc;
  group.visibility = vis;
  group.avatar = nextAvatar;

  if (vis === 'public') {
    const cleanUsername = normalizeUsername(
      payload.username != null ? payload.username : group.username
    );
    assertUsernameFormat(cleanUsername);
    const same = wasPublic
      && String(group.usernameNormalized || '').toLowerCase() === cleanUsername.toLowerCase();
    if (!same) {
      const availability = await checkGroupUsernameAvailability(cleanUsername, group._id);
      if (!availability.available) {
        throw badRequest('Bu username band', { field: 'username' });
      }
    }
    group.username = cleanUsername;
  } else {
    group.username = '';
    if (payload.rotateSecret === true || !group.secretToken) {
      group.secretToken = await allocateSecretSlug(group._id);
    }
  }

  try {
    await group.save();
  } catch (err) {
    if (err?.code === 11000) {
      const key = err.keyPattern && Object.keys(err.keyPattern)[0];
      if (key === 'usernameNormalized') {
        throw badRequest('Bu username band', { field: 'username' });
      }
      if (key === 'secretToken') {
        throw badRequest('Guruh saqlanmadi');
      }
      throw badRequest('Guruh saqlanmadi');
    }
    if (err?.name === 'ValidationError') {
      throw badRequest(err.message);
    }
    throw err;
  }

  if (oldAvatar) await dropGroupAvatarFile(oldAvatar);
  const row = await getGroupForMember(me, gid);
  publishProfileSettings(group, row);
  return row;
};

module.exports = {
  checkGroupUsernameAvailability,
  createGroup,
  listMemberCandidates,
  listMyGroups,
  listOwnedGroups,
  getGroupForMember,
  getGroupForViewer,
  lookupGroupBySlug,
  assertGroupVisit,
  joinGroupBySlug,
  appointAdmin,
  restrictWrite,
  kickMember,
  blockMember,
  unblockMember,
  addMembersToGroup,
  setGroupWriteAccess,
  setGroupAllowMedia,
  setGroupPinAccess,
  updateGroupProfile,
  hideGroupForMe,
  deleteGroupForever,
  joinMemberUpdate,
};
