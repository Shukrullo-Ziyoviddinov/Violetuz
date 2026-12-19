'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const mongoose = require('mongoose');
const cache = require('../repositories/homeFeedCache.repository');
const preferences = require('../repositories/preferenceChanges.read');
const rank = require('../rank/buildFeed');
const locks = require('../../recommendation/repositories/jobLock.repository');
const { homeFeedWeights } = require('../config/homeFeedWeights');
const Movie = require('../../models/Movie.model');

const uid = new mongoose.Types.ObjectId();
const now = Date.now();
const minAge = homeFeedWeights.minPersonalRefreshIntervalMs;
const movie = (id, position = 1) => ({ movieId: String(id), position, score: 1, sourceType: 'personal' });
const rows = (ids, age, batchId = 'old') => ids.map((id, index) => ({
  ...movie(id, index + 1), generatedAt: new Date(now - age), batchId, batchSize: ids.length,
}));

let state;
test.mock.method(cache, 'listHomeFeedCache', async () => state.cached);
test.mock.method(preferences, 'hasPreferenceChangesSince', async () => {
  state.checks++;
  if (state.checkError) throw state.checkError;
  return state.changed;
});
test.mock.method(rank, 'buildHomeFeed', async () => {
  state.builds++;
  if (state.waitForBuild) await state.waitForBuild;
  if (state.buildError) throw state.buildError;
  return { movies: [movie(9), movie(8, 2)] };
});
test.mock.method(cache, 'replaceHomeFeedCache', async (userId, movies, { generatedAt }) => {
  state.writes++;
  if (state.writeError) throw state.writeError;
  state.cached = movies.map((row) => ({ ...row, generatedAt, batchId: 'new', batchSize: movies.length }));
});
test.mock.method(locks, 'tryAcquireJobLock', async () => {
  state.acquires++;
  state.onAcquire?.();
  return { acquired: state.acquire, owner: 'owner' };
});
test.mock.method(locks, 'renewJobLock', async () => state.renew);
test.mock.method(locks, 'releaseJobLock', async () => { state.releases++; });
const { getLoginHomeFeed, getLoginHomeFeedPage } = require('../services/loginFeed.service');

test.beforeEach(() => {
  state = { cached: rows([1, 2], minAge + 1), changed: false, acquire: true, renew: true,
    checks: 0, builds: 0, writes: 0, acquires: 0, releases: 0 };
});

test('recent feeds avoid preference checks and older unchanged feeds avoid recomputation', async () => {
  state.cached = rows([1, 2], minAge - 1);
  state.changed = true;
  assert.equal((await getLoginHomeFeed(uid, now)).source, 'cache');
  assert.equal(state.checks, 0);
  state.cached = rows([1, 2], minAge + 1);
  state.changed = false;
  const result = await getLoginHomeFeed(uid, now);
  assert.equal(result.source, 'cache');
  assert.deepEqual(result.movies, [movie(1), movie(2, 2)]);
  assert.equal(state.checks, 1);
  assert.equal(state.writes, 0);
});

test('legacy cache rows remain readable and a failed freshness check is retried on the next request', async (t) => {
  state.cached = state.cached.map(({ batchSize, ...row }) => row);
  state.checkError = new Error('temporary preference read failure');
  t.mock.method(console, 'error', () => {});
  assert.equal((await getLoginHomeFeed(uid, now)).source, 'cache');
  assert.equal(state.writes, 0);
  state.checkError = null;
  state.changed = true;
  assert.equal((await getLoginHomeFeed(uid, now + 1)).source, 'computed');
  assert.equal(state.writes, 1);
});

test('new preferences refresh before four hours and concurrent requests share one write', async () => {
  state.changed = true;
  let finish;
  state.waitForBuild = new Promise(resolve => { finish = resolve; });
  const requests = [getLoginHomeFeed(uid, now), getLoginHomeFeed(String(uid), now)];
  finish();
  const [first, second] = await Promise.all(requests);
  assert.deepEqual(first, second);
  assert.equal(first.source, 'computed');
  assert.equal(state.builds, 1);
  assert.equal(state.writes, 1);
  assert.equal(state.acquires, 1);
  assert.equal(state.releases, 1);
  assert.equal(state.cached[0].generatedAt.getTime(), now);
  assert.equal((await getLoginHomeFeed(uid, now + 1)).source, 'cache');
  assert.equal(state.writes, 1);
});

test('four-hour expiry and incomplete batches require a refresh', async () => {
  state.cached = rows([1, 2], homeFeedWeights.precomputeIntervalMs);
  assert.equal((await getLoginHomeFeed(uid, now)).source, 'computed');
  state.cached = [{ ...rows([1], 0)[0], batchSize: 2 }];
  assert.equal((await getLoginHomeFeed(uid, now)).source, 'computed');
  assert.equal(state.writes, 2);
});

test('lock contention keeps a complete old feed and rejects incomplete batches safely', async () => {
  state.acquire = false;
  state.changed = true;
  assert.equal((await getLoginHomeFeed(uid, now)).source, 'cache');
  state.cached = [{ ...rows([1], 0)[0], batchSize: 2 }];
  await assert.rejects(getLoginHomeFeed(uid, now), { status: 503 });
  assert.equal(state.builds, 0);
  assert.equal(state.writes, 0);
});

test('a cache published by another worker before lock acquisition is reused', async () => {
  state.changed = true;
  state.onAcquire = () => { state.cached = rows([7, 6], 0, 'other-worker'); };
  const result = await getLoginHomeFeed(uid, now);
  assert.equal(result.source, 'cache');
  assert.deepEqual(result.movies, [movie(7), movie(6, 2)]);
  assert.equal(state.builds, 0);
  assert.equal(state.writes, 0);
  assert.equal(state.releases, 1);
});

test('failed writes or an expired lease release the lock and permit a retry', async () => {
  state.changed = true;
  state.renew = false;
  await assert.rejects(getLoginHomeFeed(uid, now), { status: 503 });
  assert.equal(state.writes, 0);
  state.renew = true;
  state.writeError = new Error('write failed');
  await assert.rejects(getLoginHomeFeed(uid, now), /write failed/);
  state.writeError = null;
  assert.equal((await getLoginHomeFeed(uid, now)).source, 'computed');
  assert.equal(state.releases, 3);
});

test('scroll continuation rejects an updated ranking before returning cards', async (t) => {
  const find = t.mock.method(Movie, 'find', (filter) => ({
    select() { return this; },
    lean: async () => filter.id.$in.map(id => ({ id, title: { uz: String(id) }, homeImg: {} })),
  }));
  const first = await getLoginHomeFeedPage(uid, { limit: 1, includeGenres: false, nowMs: now });
  assert.deepEqual(first.movies.map(row => row.id), [1]);
  state.changed = true;
  await assert.rejects(getLoginHomeFeedPage(uid, { offset: first.nextOffset, limit: 1, version: first.version, includeGenres: false, nowMs: now }), { status: 409 });
  assert.equal(find.mock.callCount(), 1);
  const refreshed = await getLoginHomeFeedPage(uid, { limit: 1, includeGenres: false, nowMs: now + 1 });
  assert.deepEqual(refreshed.movies.map(row => row.id), [9]);
});
