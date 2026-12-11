'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const Movie = require('../models/Movie.model');
const movieService = require('./movie.service');
const bannerService = require('./banner.service');
const { getBanners } = require('../controllers/banner.controller');

test('Home card requests project fields and look up only the requested film IDs', async (t) => {
  const find = t.mock.method(Movie, 'find', () => ({
    sort() { return this; },
    lean: async () => [{ id: 9, title: { uz: 'Film' } }],
  }));
  assert.deepEqual(await movieService.getAll({ view: 'home', ids: '9,11' }), [{ id: 9, title: { uz: 'Film' } }]);
  const [filter, projection] = find.mock.calls[0].arguments;
  assert.deepEqual(filter, { id: { $in: [9, 11] } });
  assert.equal(projection.title, 1);
  assert.equal(projection.homeImg, 1);
  assert.equal(projection.episodes, undefined);
  await assert.rejects(() => movieService.getAll({ view: 'home', ids: 'bad' }), { status: 400 });
});

test('the enriched banner response selects metadata for linked films and preserves the legacy payload', async (t) => {
  const banners = [{ id: 1, movieId: 9 }, { id: 2, movieId: 9 }, { id: 3, movieId: 99 }];
  t.mock.method(bannerService, 'getAll', async () => banners);
  const find = t.mock.method(Movie, 'find', () => ({
    lean: async () => [{ id: 9, title: { uz: 'Film' } }],
  }));
  let payload;
  const res = { status: () => res, json: (data) => { payload = data; } };
  await getBanners({ query: {} }, res);
  assert.deepEqual(payload.data, banners);
  assert.equal(find.mock.callCount(), 0);
  await getBanners({ query: { includeMovie: '1' } }, res);
  assert.deepEqual(find.mock.calls[0].arguments[0], { id: { $in: [9, 99] } });
  assert.deepEqual(payload.data.map(({ movie }) => movie?.id ?? null), [9, 9, null]);
});
