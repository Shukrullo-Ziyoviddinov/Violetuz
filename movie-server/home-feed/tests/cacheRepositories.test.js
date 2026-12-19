'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const mongoose = require('mongoose');
const { WatchEvent, UserRecommendation, JobLock } = require('../../recommendation/models');
const { HomeFeedCache } = require('../models');
const { hasPreferenceChangesSince } = require('../repositories/preferenceChanges.read');
const { replaceHomeFeedCache } = require('../repositories/homeFeedCache.repository');
const { renewJobLock } = require('../../recommendation/repositories/jobLock.repository');

test('preference checks are scoped to the authenticated user and existing recommendation inputs', async (t) => {
  const uid = new mongoose.Types.ObjectId();
  const since = new Date('2026-12-19T12:00:00Z');
  const watched = t.mock.method(WatchEvent, 'exists', async () => null);
  const recommended = t.mock.method(UserRecommendation, 'exists', async () => ({ _id: 'new' }));
  assert.equal(await hasPreferenceChangesSince(uid, since), true);
  const watchFilter = watched.mock.calls[0].arguments[0];
  const recommendationFilter = recommended.mock.calls[0].arguments[0];
  assert.equal(String(watchFilter.userId), String(uid));
  assert.equal(String(recommendationFilter.userId), String(uid));
  assert.deepEqual(watchFilter.createdAt, { $gte: since });
  assert.deepEqual(recommendationFilter.generatedAt, { $gte: since });
  assert.ok(watchFilter.category.$nin.includes('anonslar'));
  assert.deepEqual(recommendationFilter.category, watchFilter.category);
  assert.equal(await hasPreferenceChangesSince('invalid', since), false);
  assert.equal(watched.mock.callCount(), 1);
});

test('cache batch writes retain the computation timestamp and expected row count', async (t) => {
  const uid = new mongoose.Types.ObjectId();
  const generatedAt = new Date('2026-12-19T12:00:00Z');
  const bulk = t.mock.method(HomeFeedCache, 'bulkWrite', async () => ({}));
  const cleanup = t.mock.method(HomeFeedCache, 'deleteMany', async () => ({}));
  const result = await replaceHomeFeedCache(uid, [
    { movieId: '12', position: 1, score: 1, sourceType: 'personal' },
    { movieId: '13', position: 2, score: 0.5, sourceType: 'fresh' },
  ], { generatedAt });
  const [ops] = bulk.mock.calls[0].arguments;
  assert.equal(result.written, 2);
  for (const { updateOne } of ops) {
    assert.equal(String(updateOne.filter.userId), String(uid));
    assert.equal(updateOne.update.$set.batchId, result.batchId);
    assert.equal(updateOne.update.$set.batchSize, 2);
    assert.equal(updateOne.update.$set.generatedAt, generatedAt);
  }
  assert.deepEqual(cleanup.mock.calls[0].arguments[0], { userId: uid, batchId: { $ne: result.batchId } });
});

test('only the current owner of an unexpired lock may renew it', async (t) => {
  const update = t.mock.method(JobLock, 'updateOne', async () => ({ matchedCount: 1 }));
  assert.equal(await renewJobLock('home-feed:refresh:123', 'owner', 60_000), true);
  const [filter, mutation] = update.mock.calls[0].arguments;
  assert.equal(filter.jobName, 'home-feed:refresh:123');
  assert.equal(filter.owner, 'owner');
  assert.equal(mutation.$set.lockedUntil.getTime() - filter.lockedUntil.$gt.getTime(), 60_000);
  update.mock.mockImplementation(async () => ({ matchedCount: 0 }));
  assert.equal(await renewJobLock('home-feed:refresh:123', 'old-owner', 60_000), false);
});
