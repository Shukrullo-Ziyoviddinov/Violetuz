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
