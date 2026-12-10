'use strict';

const mongoose = require('mongoose');
const Group = require('../models/Group.model');
const { badRequest, notFound } = require('../../utils/errors');

const USER_ID_RE = /^[a-f0-9]{24}$/i;

const toClientGroupShare = (row) => {
  const card = row?.groupShare;
  const slug = String(card?.slug || '').trim();
  const name = String(card?.name || '').trim();
  if (!slug || !name) return null;
  return {
    id: String(card.id || ''),
    slug: slug.slice(0, 30),
    name: name.slice(0, 80),
    avatar: String(card.avatar || '').trim().slice(0, 500),
    memberCount: Math.max(0, Number(card.memberCount) || 0),
  };
};

const slugOf = (group) => {
  if (String(group?.visibility || '') === 'secret') {
    return String(group.secretToken || '').trim();
  }
  return String(group.username || '').trim();
};

const toGroupShare = (group) => {
  const name = String(group?.name || '').trim().slice(0, 80);
  const slug = slugOf(group);
  if (!name || !slug) throw badRequest('Guruh yuborilmaydi');
  return {
    id: String(group._id),
    slug: slug.slice(0, 30),
    name,
    avatar: String(group.avatar || '').trim().slice(0, 500),
    memberCount: Array.isArray(group.members) ? group.members.length : 0,
  };
};

const GROUP_SHARE_SELECT = '_id name avatar visibility username secretToken members';

const resolveGroupShare = async (raw) => {
  if (raw == null || raw === false) return null;
  if (typeof raw !== 'object') throw badRequest('Guruh noto‘g‘ri');
  const slug = String(raw.slug || '').trim().replace(/^@+/, '').toLowerCase();
  const id = String(raw.id || '').trim().toLowerCase();
  let group = null;
  if (slug && slug.length >= 3 && slug.length <= 30) {
    group = await Group.findOne({
      $or: [
        { visibility: 'public', usernameNormalized: slug },
        { visibility: 'secret', secretToken: slug },
      ],
    }).select(GROUP_SHARE_SELECT).lean();
  }
  if (!group && USER_ID_RE.test(id) && mongoose.Types.ObjectId.isValid(id)) {
    group = await Group.findById(id).select(GROUP_SHARE_SELECT).lean();
  }
  if (!group) throw notFound('Guruh topilmadi');
  return toGroupShare(group);
};

module.exports = {
  toClientGroupShare,
  resolveGroupShare,
};
