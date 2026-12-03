'use strict';

const mongoose = require('mongoose');
const User = require('../models/User.model');
const ChatBlock = require('./models/Block.model');
const { badRequest, notFound } = require('../utils/errors');

const USER_ID_RE = /^[a-f0-9]{24}$/i;

const normalize = (value) => String(value || '').trim().toLowerCase();

const isUserId = (value) => USER_ID_RE.test(normalize(value))
  && mongoose.Types.ObjectId.isValid(normalize(value));

const pairKey = (blockerId, blockedId) => `${normalize(blockerId)}:${normalize(blockedId)}`;

const asOid = (value) => new mongoose.Types.ObjectId(normalize(value));

const pairs = new Set();

const remember = (blockerId, blockedId) => {
  pairs.add(pairKey(blockerId, blockedId));
};

const forget = (blockerId, blockedId) => {
  pairs.delete(pairKey(blockerId, blockedId));
};

const primeBlocks = async () => {
  const rows = await ChatBlock.find({}).select('blockerId blockedId').lean();
  pairs.clear();
  (rows || []).forEach((row) => remember(row.blockerId, row.blockedId));
};

const isBlocked = async (blockerId, blockedId) => {
  const blocker = normalize(blockerId);
  const blocked = normalize(blockedId);
  if (!isUserId(blocker) || !isUserId(blocked) || blocker === blocked) return false;
  const row = await ChatBlock.findOne({
    blockerId: asOid(blocker),
    blockedId: asOid(blocked),
  }).select('_id').lean();
  if (row) remember(blocker, blocked);
  else forget(blocker, blocked);
  return Boolean(row);
};

const hidesPresenceFrom = (targetId, watcherId) => pairs.has(pairKey(targetId, watcherId));

const isEitherBlocked = async (leftId, rightId) => {
  const left = normalize(leftId);
  const right = normalize(rightId);
  if (!isUserId(left) || !isUserId(right) || left === right) return false;
  const row = await ChatBlock.findOne({
    $or: [
      { blockerId: asOid(left), blockedId: asOid(right) },
      { blockerId: asOid(right), blockedId: asOid(left) },
    ],
  }).select('blockerId blockedId').lean();
  if (!row) {
    forget(left, right);
    forget(right, left);
    return false;
  }
  remember(row.blockerId, row.blockedId);
  return true;
};

const blockRelation = async (meId, peerId) => {
  const me = normalize(meId);
  const peer = normalize(peerId);
  if (!isUserId(me) || !isUserId(peer) || me === peer) {
    return { blockedByMe: false, blockedMe: false };
  }
  const rows = await ChatBlock.find({
    $or: [
      { blockerId: asOid(me), blockedId: asOid(peer) },
      { blockerId: asOid(peer), blockedId: asOid(me) },
    ],
  }).select('blockerId blockedId').lean();
  let blockedByMe = false;
  let blockedMe = false;
  (rows || []).forEach((row) => {
    const blocker = normalize(row.blockerId);
    const blocked = normalize(row.blockedId);
    remember(blocker, blocked);
    if (blocker === me && blocked === peer) blockedByMe = true;
    if (blocker === peer && blocked === me) blockedMe = true;
  });
  if (!blockedByMe) forget(me, peer);
  if (!blockedMe) forget(peer, me);
  return { blockedByMe, blockedMe };
};

const blockMapFor = async (meId) => {
  const me = normalize(meId);
  const blockedByMe = new Set();
  const blockedMe = new Set();
  if (!isUserId(me)) return { blockedByMe, blockedMe };
  const rows = await ChatBlock.find({
    $or: [{ blockerId: asOid(me) }, { blockedId: asOid(me) }],
  }).select('blockerId blockedId').lean();
  (rows || []).forEach((row) => {
    const blocker = normalize(row.blockerId);
    const blocked = normalize(row.blockedId);
    remember(blocker, blocked);
    if (blocker === me) blockedByMe.add(blocked);
    if (blocked === me) blockedMe.add(blocker);
  });
  return { blockedByMe, blockedMe };
};

const otherIdsFor = async (meId) => {
  const { blockedByMe, blockedMe } = await blockMapFor(meId);
  return [...new Set([...blockedByMe, ...blockedMe])];
};

const loadPeerId = async (peer) => {
  if (!isUserId(peer)) throw badRequest('Foydalanuvchi topilmadi');
  const user = await User.findById(peer).select('_id').lean();
  if (!user) throw notFound('Foydalanuvchi topilmadi');
  return user;
};

const blockPeer = async (meId, peerId) => {
  const me = normalize(meId);
  const peer = normalize(peerId);
  if (!isUserId(me)) throw badRequest('Hisob topilmadi');
  if (me === peer) throw badRequest('O‘zingizni bloklab bo‘lmaydi');
  await loadPeerId(peer);
  const blockerId = asOid(me);
  const blockedId = asOid(peer);
  await ChatBlock.updateOne(
    { blockerId, blockedId },
    { $setOnInsert: { blockerId, blockedId } },
    { upsert: true }
  );
  remember(me, peer);
  return { blockedByMe: true, blockedMe: await isBlocked(peer, me) };
};

const unblockPeer = async (meId, peerId) => {
  const me = normalize(meId);
  const peer = normalize(peerId);
  if (!isUserId(me)) throw badRequest('Hisob topilmadi');
  if (!isUserId(peer) || me === peer) throw badRequest('Foydalanuvchi topilmadi');
  await ChatBlock.deleteOne({ blockerId: asOid(me), blockedId: asOid(peer) });
  forget(me, peer);
  return { blockedByMe: false, blockedMe: await isBlocked(peer, me) };
};

module.exports = {
  primeBlocks,
  isBlocked,
  hidesPresenceFrom,
  isEitherBlocked,
  blockRelation,
  blockMapFor,
  otherIdsFor,
  blockPeer,
  unblockPeer,
};
