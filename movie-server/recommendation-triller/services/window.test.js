'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { sliceTrillerWindow } = require('./window');

const ordered = [42, 3, 18, 9].map((id) => ({ id, title: 'Title', video: 'video', videoImg: 'poster' }));

test('only the requested window is returned and continuation preserves the ranker order', () => {
  const list = [ordered[0], { id: 999 }, ...ordered.slice(1)];
  const first = sliceTrillerWindow(list, { offset: '0', limit: '2' });
  assert.deepEqual(first.items, ordered.slice(0, 2));
  assert.equal(first.nextOffset, 2);
  assert.equal(first.hasMore, true);
  const second = sliceTrillerWindow(list, { offset: first.nextOffset, limit: 2, version: first.version });
  assert.deepEqual(second.items, ordered.slice(2));
  assert.equal(second.hasMore, false);
});

test('changes in ranking cannot be appended and window bounds are enforced', () => {
  const first = sliceTrillerWindow(ordered, { offset: 0, limit: 1 });
  assert.throws(
    () => sliceTrillerWindow([...ordered].reverse(), { offset: 1, limit: 1, version: first.version }),
    { status: 409 }
  );
  assert.throws(() => sliceTrillerWindow(ordered, { offset: -1, limit: 1 }), { status: 400 });
  assert.throws(() => sliceTrillerWindow(ordered, { offset: 0, limit: 41 }), { status: 400 });
});

test('controller keeps the legacy list and uses the same ranker inputs for paged requests', async () => {
  const service = require('./serve.service');
  const original = service.serveTrillerList;
  const calls = [];
  service.serveTrillerList = async (input) => {
    calls.push(input);
    return ordered;
  };
  const path = require.resolve('../../controllers/triller.controller');
  const { getTrillers, postGuestTrillers } = require(path);
  const result = {};
  const res = { status: () => res, json: (payload) => { result.body = payload; } };
  try {
    await getTrillers({ authUser: { _id: 'account-a' }, query: {} }, res);
    assert.deepEqual(result.body.data, ordered);
    assert.equal(result.body.count, 4);

    await getTrillers({ authUser: { _id: 'account-a' }, query: { offset: '0', limit: '1' } }, res);
    const first = result.body.data;
    assert.deepEqual(first.items, ordered.slice(0, 1));
    assert.deepEqual(calls.slice(0, 2), [{ userId: 'account-a' }, { userId: 'account-a' }]);

    const localHistory = [{ m: 1, t: 2, r: 0.7 }];
    const videoProgress = [{ id: 42, r: 0.3 }];
    await postGuestTrillers({
      body: { localHistory, videoProgress, offset: 1, limit: 2, version: first.version },
    }, res);
    assert.deepEqual(result.body.data.items, ordered.slice(1, 3));
    assert.deepEqual(calls[2], { localHistory, videoProgress, userAge: undefined });
  } finally {
    service.serveTrillerList = original;
    delete require.cache[path];
  }
});
