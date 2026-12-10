'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readCategoryWindow } = require('./categoryWindow.service');

test('hydrates only the requested cards and continues the same ranking', async () => {
  const ranking = { items: [3, 1, 4, 2].map((id, i) => ({ movieId: String(id), rank: i + 1 })) };
  const calls = [];
  const read = async (ids) => {
    calls.push(ids);
    return ids.map((id) => ({ id: Number(id) }));
  };
  const first = await readCategoryWindow(ranking, { offset: 0, limit: 2 }, read);
  const next = await readCategoryWindow(ranking, { offset: first.nextOffset, limit: 1, version: first.version }, read);
  assert.deepEqual(first.movies.map((movie) => movie.id), [3, 1]);
  assert.deepEqual(next.movies.map((movie) => movie.id), [4]);
  assert.deepEqual(calls, [['3', '1'], ['4']]);
  await assert.rejects(
    readCategoryWindow({ items: [...ranking.items].reverse() }, { offset: 2, version: first.version }, read),
    { status: 409 }
  );
});

test('filters the full ranking before hydrating its visible window', async () => {
  const ranking = { items: [1, 2, 3].map((id) => ({ movieId: String(id), rank: id })) };
  const calls = [];
  const read = async (ids, fields) => {
    calls.push({ ids, fields });
    return ids.map((id) => ({ id: Number(id), filterGenre: id === '1' ? ['Comedy'] : ['Drama'] }));
  };
  const page = await readCategoryWindow(ranking, { offset: 0, limit: 1, filters: { genres: ['Drama'] } }, read);
  assert.deepEqual(page.movies.map((movie) => movie.id), [2]);
  assert.equal(page.hasMore, true);
  assert.deepEqual(calls.map(({ ids }) => ids), [['1', '2', '3'], ['2']]);
});

test('deleted cached movies do not leave an empty window or shift the next offset', async () => {
  const ranking = { items: [1, 2, 3, 4].map((id) => ({ movieId: String(id), rank: id })) };
  const read = async (ids) => ids.filter((id) => id !== '1' && id !== '2').map((id) => ({ id: Number(id) }));
  const first = await readCategoryWindow(ranking, { offset: 0, limit: 1 }, read);
  assert.deepEqual(first.movies.map((movie) => movie.id), [3]);
  assert.equal(first.nextOffset, 3);
  assert.equal(first.hasMore, true);
  const second = await readCategoryWindow(ranking, { offset: first.nextOffset, limit: 1, version: first.version }, read);
  assert.deepEqual(second.movies.map((movie) => movie.id), [4]);
  assert.equal(second.hasMore, false);
});
