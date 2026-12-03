const { test } = require('node:test');
const assert = require('node:assert/strict');

const ME = '6a6826b38e66e2b6f64b25ac';
const PEER = '6a80677eaa8558e009607e22';

const loadBlock = (store) => {
  const blockPath = require.resolve('./block');
  const modelPath = require.resolve('./models/Block.model');
  const userPath = require.resolve('../models/User.model');
  delete require.cache[blockPath];
  delete require.cache[modelPath];
  delete require.cache[userPath];

  const rows = store.rows;

  require.cache[userPath] = {
    id: userPath,
    filename: userPath,
    loaded: true,
    exports: {
      findById(id) {
        return {
          select() {
            return {
              lean: async () => (store.users.has(String(id).toLowerCase()) ? { _id: id } : null),
            };
          },
        };
      },
    },
  };

  const matches = (filter, row) => {
    const blocker = String(row.blockerId).toLowerCase();
    const blocked = String(row.blockedId).toLowerCase();
    if (filter.$or) return filter.$or.some((item) => matches(item, row));
    if (filter.blockerId && filter.blockedId) {
      return blocker === String(filter.blockerId).toLowerCase()
        && blocked === String(filter.blockedId).toLowerCase();
    }
    if (filter.blockerId) return blocker === String(filter.blockerId).toLowerCase();
    if (filter.blockedId) return blocked === String(filter.blockedId).toLowerCase();
    return true;
  };

  require.cache[modelPath] = {
    id: modelPath,
    filename: modelPath,
    loaded: true,
    exports: {
      find(filter) {
        const found = rows.filter((row) => matches(filter || {}, row));
        return {
          select() {
            return { lean: async () => found.map((row) => ({ ...row })) };
          },
        };
      },
      findOne(filter) {
        const found = rows.find((row) => matches(filter || {}, row));
        return {
          select() {
            return { lean: async () => (found ? { ...found } : null) };
          },
        };
      },
      async updateOne(filter, _update) {
        if (!rows.some((row) => matches(filter, row))) {
          rows.push({
            blockerId: String(filter.blockerId),
            blockedId: String(filter.blockedId),
          });
        }
        return { acknowledged: true };
      },
      async deleteOne(filter) {
        const at = rows.findIndex((row) => matches(filter, row));
        if (at >= 0) rows.splice(at, 1);
        return { deletedCount: at >= 0 ? 1 : 0 };
      },
    },
  };

  return require('./block');
};

test('bloklangan odam yozolmaydi, ochilgach yozadi', async () => {
  const store = { rows: [], users: new Set([ME, PEER]) };
  const api = loadBlock(store);
  await api.blockPeer(ME, PEER);
  assert.equal(await api.isBlocked(ME, PEER), true);
  assert.equal(await api.isEitherBlocked(ME, PEER), true);
  assert.equal(api.hidesPresenceFrom(ME, PEER), true);
  await api.unblockPeer(ME, PEER);
  assert.equal(await api.isBlocked(ME, PEER), false);
  assert.equal(await api.isEitherBlocked(ME, PEER), false);
  assert.equal(api.hidesPresenceFrom(ME, PEER), false);
});

test('ikki tomon bloklasa ham yozish yopiq', async () => {
  const store = { rows: [], users: new Set([ME, PEER]) };
  const api = loadBlock(store);
  await api.blockPeer(ME, PEER);
  await api.blockPeer(PEER, ME);
  assert.equal(await api.isEitherBlocked(ME, PEER), true);
  await api.unblockPeer(ME, PEER);
  assert.equal(await api.isEitherBlocked(ME, PEER), true);
  await api.unblockPeer(PEER, ME);
  assert.equal(await api.isEitherBlocked(ME, PEER), false);
});

test('o‘zini bloklab bo‘lmaydi', async () => {
  const store = { rows: [], users: new Set([ME]) };
  const api = loadBlock(store);
  await assert.rejects(() => api.blockPeer(ME, ME), (err) => err.status === 400);
});
