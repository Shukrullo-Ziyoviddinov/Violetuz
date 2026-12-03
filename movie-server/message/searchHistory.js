'use strict';

const MessageSearchHistory = require('./models/SearchHistory.model');
const { otherIdsFor } = require('./block');
const { KINDS } = MessageSearchHistory;
const { badRequest, notFound } = require('../utils/errors');

const MAX_HISTORY = 40;
const USER_ID_RE = /^[a-f0-9]{24}$/i;

const isUserId = (value) => USER_ID_RE.test(String(value || '').trim());

const kindOf = (raw) => {
  const kind = String(raw || '').trim().toLowerCase();
  if (!KINDS.includes(kind)) throw badRequest('Tur noto‘g‘ri');
  return kind;
};

const idOf = (raw) => {
  const id = String(raw || '').trim();
  if (!id) throw badRequest('Id majburiy');
  return id;
};

const toCard = (row) => ({
  kind: row.kind,
  id: String(row.itemId),
  name: String(row.name || '').trim(),
  username: String(row.username || '').trim(),
  avatar: String(row.avatar || '').trim(),
});

const trimHistory = async (userId) => {
  const overflow = await MessageSearchHistory.find({ userId })
    .sort({ clickedAt: -1 })
    .skip(MAX_HISTORY)
    .select('_id')
    .lean();
  if (!overflow.length) return;
  await MessageSearchHistory.deleteMany({ _id: { $in: overflow.map((row) => row._id) } });
};

const listSearchHistory = async (userId) => {
  const owner = String(userId || '').trim();
  if (!isUserId(owner)) return [];
  const rows = await MessageSearchHistory.find({ userId: owner })
    .sort({ clickedAt: -1 })
    .limit(MAX_HISTORY)
    .lean();
  const blocked = new Set(await otherIdsFor(owner));
  return {
    items: rows.map(toCard).filter((item) => item.kind !== 'user' || !blocked.has(String(item.id).toLowerCase())),
  };
};

const recordSearchHistory = async (userId, payload) => {
  const owner = String(userId || '').trim();
  if (!isUserId(owner)) throw badRequest('Hisob topilmadi');
  const kind = kindOf(payload?.kind);
  const itemId = idOf(payload?.id);
  const name = String(payload?.name || '').trim().slice(0, 120);
  const username = String(payload?.username || '').trim().slice(0, 40);
  const avatar = String(payload?.avatar || '').trim().slice(0, 500);
  const now = new Date();
  const row = await MessageSearchHistory.findOneAndUpdate(
    { userId: owner, kind, itemId },
    {
      $set: { name, username, avatar, clickedAt: now },
      $setOnInsert: { userId: owner, kind, itemId },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();
  await trimHistory(owner);
  return toCard(row);
};

const removeSearchHistory = async (userId, payload) => {
  const owner = String(userId || '').trim();
  if (!isUserId(owner)) throw badRequest('Hisob topilmadi');
  const kind = kindOf(payload?.kind);
  const itemId = idOf(payload?.id);
  const deleted = await MessageSearchHistory.findOneAndDelete({
    userId: owner,
    kind,
    itemId,
  }).lean();
  if (!deleted) throw notFound('Tarix yozuvi topilmadi');
  return toCard(deleted);
};

const clearSearchHistory = async (userId) => {
  const owner = String(userId || '').trim();
  if (!isUserId(owner)) throw badRequest('Hisob topilmadi');
  const result = await MessageSearchHistory.deleteMany({ userId: owner });
  return { deletedCount: result.deletedCount || 0 };
};

module.exports = {
  listSearchHistory,
  recordSearchHistory,
  removeSearchHistory,
  clearSearchHistory,
};
