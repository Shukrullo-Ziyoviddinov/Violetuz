'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const Movie = require('../../models/Movie.model');
const { MovieSimilarCache } = require('../models');
const { getSimilarMovies } = require('./similar.controller');

const request = (query) => new Promise((resolve, reject) => {
  const res = { status: () => res, json: (body) => resolve(body.data) };
  getSimilarMovies({ params: { movieId: '12' }, query }, res, reject);
});

test('similar windows hydrate only requested ranked movies and reject changed orders', async (t) => {
  let ranked = [9, 3, 8, 6].map((similarMovieId, index) => ({
    movieId: 12, similarMovieId, position: index + 1, layer: 'general', score: 1,
  }));
  t.mock.method(MovieSimilarCache, 'find', () => ({
    select() { return this; }, sort() { return this; }, limit() { return this; },
    lean: async () => ranked,
  }));
  const find = t.mock.method(Movie, 'find', (filter) => ({
    select() { return this; },
    lean: async () => [...filter.id.$in].reverse().map((id) => ({ id })),
  }));
  const first = await request({ offset: '0', limit: '2' });
  assert.deepEqual(first.movies.map(({ id }) => id), [9, 3]);
  assert.deepEqual(find.mock.calls[0].arguments[0], { id: { $in: [9, 3] } });
  assert.equal(first.nextOffset, 2);
  const second = await request({ offset: '2', limit: '2', version: first.version });
  assert.deepEqual(second.movies.map(({ id }) => id), [8, 6]);
  assert.deepEqual(find.mock.calls[1].arguments[0], { id: { $in: [8, 6] } });
  assert.equal(second.hasMore, false);
  ranked = ranked.slice().reverse();
  await assert.rejects(request({ offset: '2', limit: '2', version: first.version }), { status: 409 });
  assert.equal(find.mock.callCount(), 2);
});

test('deleted catalog entries do not shift the server cursor or fetch extra cards', async (t) => {
  const ranked = [9, 3, 8].map((similarMovieId, index) => ({
    movieId: 12, similarMovieId, position: index + 1, layer: 'general', score: 1,
  }));
  t.mock.method(MovieSimilarCache, 'find', () => ({
    select() { return this; }, sort() { return this; }, limit() { return this; },
    lean: async () => ranked,
  }));
  const find = t.mock.method(Movie, 'find', (filter) => ({
    select() { return this; },
    lean: async () => filter.id.$in.filter((id) => id !== 3).map((id) => ({ id })),
  }));
  const first = await request({ offset: '0', limit: '2' });
  assert.deepEqual(first.movies.map(({ id }) => id), [9]);
  assert.equal(first.nextOffset, 2);
  assert.equal(first.hasMore, true);
  const second = await request({ offset: '2', limit: '1', version: first.version });
  assert.deepEqual(second.movies.map(({ id }) => id), [8]);
  assert.deepEqual(find.mock.calls[1].arguments[0], { id: { $in: [8] } });
  assert.equal(second.hasMore, false);
});

test('already visible recommendations and repeated IDs are skipped before reading cards', async (t) => {
  const ranked = [9, 9, 3, 8, 6, 5].map((similarMovieId, index) => ({
    movieId: 12, similarMovieId, position: index + 1, layer: 'general', score: 1,
  }));
  t.mock.method(MovieSimilarCache, 'find', () => ({
    select() { return this; }, sort() { return this; }, limit() { return this; },
    lean: async () => ranked,
  }));
  const find = t.mock.method(Movie, 'find', (filter) => ({
    select() { return this; },
    lean: async () => [...filter.id.$in].reverse().map((id) => ({ id })),
  }));
  const first = await request({ offset: '0', limit: '2', exclude: '9' });
  assert.deepEqual(first.movies.map(({ id }) => id), [3, 8]);
  assert.deepEqual(find.mock.calls[0].arguments[0], { id: { $in: [3, 8] } });
  assert.equal(first.nextOffset, 3);
  assert.equal(first.remaining, 2);
  const second = await request({ offset: '3', limit: '2', exclude: '9,6', version: first.version });
  assert.deepEqual(second.movies.map(({ id }) => id), [5]);
  assert.deepEqual(find.mock.calls[1].arguments[0], { id: { $in: [5] } });
  assert.equal(second.nextOffset, 5);
  assert.equal(second.hasMore, false);
});
