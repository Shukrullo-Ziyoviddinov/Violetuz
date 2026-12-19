'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const Movie = require('../models/Movie.model');
const movieService = require('./movie.service');
const bannerService = require('./banner.service');
const { getBanners } = require('../controllers/banner.controller');
const ShortVideo = require('../models/ShortVideo.model');
const { getShorts } = require('../controllers/shortVideo.controller');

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

test('paged catalogue filters request lightweight fields without loading film details', async (t) => {
  const find = t.mock.method(Movie, 'find', () => ({
    sort() { return this; },
    lean: async () => [{ id: 9, filterGenre: ['Drama'] }],
  }));
  assert.deepEqual(await movieService.getAll({ view: 'filters' }), [{ id: 9, filterGenre: ['Drama'] }]);
  const [, projection] = find.mock.calls[0].arguments;
  assert.equal(projection.filterGenre, 1);
  assert.equal(projection.filterCountry, 1);
  assert.equal(projection.typeCategory, 1);
  assert.equal(projection.ratingImdb, 1);
  assert.equal(projection.episodes, undefined);
  assert.equal(projection.homeImg, undefined);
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

test('Home Shorts requests only preview fields for the ranked IDs', async (t) => {
  const preview = { id: 9, movieId: 101, type: 'movieShorts', video: { uz: '/preview.mp4' } };
  const find = t.mock.method(ShortVideo, 'find', () => ({
    sort() { return this; },
    lean: async () => [preview],
  }));
  let payload;
  const res = { status: () => res, json: (data) => { payload = data; } };
  await getShorts({ query: { ids: '9,3', view: 'home' } }, res);
  assert.deepEqual(find.mock.calls[0].arguments, [
    { id: { $in: [9, 3] } },
    { id: 1, movieId: 1, type: 1, video: 1 },
  ]);
  assert.deepEqual(payload.data, [preview]);
});

test('Movie Detail cast counts look up the selected cast and return count rows', async (t) => {
  const findOne = t.mock.method(Movie, 'findOne', () => ({
    lean: async () => ({ actors: [7, '7', '12'] }),
  }));
  const rows = [{ actorId: '7', count: 3 }, { actorId: '12', count: 1 }];
  const aggregate = t.mock.method(Movie, 'aggregate', async () => rows);

  assert.deepEqual(await movieService.getCastCounts('9'), rows);
  assert.deepEqual(findOne.mock.calls[0].arguments, [{ id: 9 }, { actors: 1 }]);
  const [pipeline] = aggregate.mock.calls[0].arguments;
  assert.deepEqual(pipeline[0].$project.matchedActors.$setIntersection[1], {
    $literal: ['7', '12'],
  });
});
