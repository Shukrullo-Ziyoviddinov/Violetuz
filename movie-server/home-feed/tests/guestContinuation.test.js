'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildGuestHomeFeedPage } = require('../services/guestFeed.service');
const { sliceFeedPage } = require('../services/feedPage');
const { MAX_AGE_MS } = require('../services/guestContinuation');

const nowMs = Date.UTC(2026, 11, 20);
const history = [{ m: 7, r: 0.9, t: nowMs - 1000 }];
const rank = [7, 3, 9, 2].map((movieId) => ({ movieId: String(movieId) }));
const readers = {
  findFeedPageCardsByIds: async (ids) => ids.map((id) => ({ id: Number(id), title: { uz: id }, homeImg: { uz: `${id}.jpg` } })),
  findFeedPageGenresByIds: async () => [],
};

test('guest continuation reads only the next cards without reranking and preserves server order', async () => {
  let builds = 0;
  const dependencies = {
    buildFeed: async () => { builds++; return { movies: rank, source: 'guest' }; },
    slicePage: (movies, page) => sliceFeedPage(movies, page, readers),
  };
  const first = await buildGuestHomeFeedPage({ localHistory: history, offset: 0, limit: 2, includeGenres: false, nowMs }, dependencies);
  assert.deepEqual(first.movies.map((movie) => movie.movieId), ['7', '3']);
  assert.equal(first.version.startsWith('g1.'), true);
  const next = await buildGuestHomeFeedPage({ localHistory: history, offset: first.nextOffset, limit: 2, version: first.version, includeGenres: false, nowMs: nowMs + 1000 }, dependencies);
  assert.deepEqual(next.movies.map((movie) => movie.movieId), ['9', '2']);
  assert.equal(next.version, first.version);
  assert.equal(builds, 1);
  assert.equal(next.hasMore, false);
});

test('continuation rejects changed history, tampering and expiry before reading cards', async () => {
  const dependencies = {
    buildFeed: async () => ({ movies: rank, source: 'guest' }),
    slicePage: (movies, page) => sliceFeedPage(movies, page, readers),
  };
  const first = await buildGuestHomeFeedPage({ localHistory: history, limit: 1, includeGenres: false, nowMs }, dependencies);
  const next = { localHistory: history, offset: 1, limit: 1, version: first.version, includeGenres: false };
  await assert.rejects(buildGuestHomeFeedPage({ ...next, localHistory: [], nowMs: nowMs + 1 }, dependencies), { status: 409 });
  await assert.rejects(buildGuestHomeFeedPage({ ...next, version: `${first.version}x`, nowMs: nowMs + 1 }, dependencies), { status: 409 });
  await assert.rejects(buildGuestHomeFeedPage({ ...next, nowMs: nowMs + MAX_AGE_MS + 1 }, dependencies), { status: 409 });
});

test('a new first page recomputes current recommendations while an existing scroll keeps its order', async () => {
  let current = rank;
  const dependencies = {
    buildFeed: async () => ({ movies: current, source: 'guest' }),
    slicePage: (movies, page) => sliceFeedPage(movies, page, readers),
  };
  const first = await buildGuestHomeFeedPage({ localHistory: history, limit: 1, includeGenres: false, nowMs }, dependencies);
  current = [...rank].reverse();
  const next = await buildGuestHomeFeedPage({ localHistory: history, offset: 1, limit: 1, version: first.version, includeGenres: false, nowMs: nowMs + 1 }, dependencies);
  const refreshed = await buildGuestHomeFeedPage({ localHistory: history, limit: 1, includeGenres: false, nowMs: nowMs + 1 }, dependencies);
  assert.deepEqual(next.movies.map((movie) => movie.movieId), ['3']);
  assert.deepEqual(refreshed.movies.map((movie) => movie.movieId), ['2']);
});

test('new continuation pages match the legacy full rerank page content and offsets', async () => {
  const dependencies = {
    buildFeed: async () => ({ movies: rank, source: 'guest' }),
    slicePage: (movies, page) => sliceFeedPage(movies, page, readers),
  };
  const options = { localHistory: history, limit: 2, includeGenres: false, nowMs };
  const first = await buildGuestHomeFeedPage(options, dependencies);
  const legacyFirst = await sliceFeedPage(rank, { offset: 0, limit: 2, includeGenres: false }, readers);
  assert.deepEqual({ movies: first.movies, hasMore: first.hasMore, nextOffset: first.nextOffset, genres: first.genres },
    { movies: legacyFirst.movies, hasMore: legacyFirst.hasMore, nextOffset: legacyFirst.nextOffset, genres: legacyFirst.genres });
  const next = await buildGuestHomeFeedPage({ ...options, offset: first.nextOffset, version: first.version }, dependencies);
  const legacyNext = await sliceFeedPage(rank, { offset: legacyFirst.nextOffset, limit: 2, version: legacyFirst.version, includeGenres: false }, readers);
  assert.deepEqual({ movies: next.movies, hasMore: next.hasMore, nextOffset: next.nextOffset, genres: next.genres },
    { movies: legacyNext.movies, hasMore: legacyNext.hasMore, nextOffset: legacyNext.nextOffset, genres: legacyNext.genres });
});

test('filtered continuation keeps the same legacy order after exclusions', async () => {
  const filteredReaders = {
    ...readers,
    findFeedPageGenresByIds: async (ids) => ids.map((id) => ({ id, filterGenre: id === '3' ? ['Action'] : ['Drama'] })),
  };
  const dependencies = {
    buildFeed: async () => ({ movies: rank, source: 'guest' }),
    slicePage: (movies, page) => sliceFeedPage(movies, page, filteredReaders),
  };
  const request = { localHistory: history, genre: 'Drama', excludeIds: ['3'], limit: 1, nowMs };
  const first = await buildGuestHomeFeedPage(request, dependencies);
  const next = await buildGuestHomeFeedPage({ ...request, offset: first.nextOffset, version: first.version }, dependencies);
  const legacyFirst = await sliceFeedPage(rank, { genre: 'Drama', excludeIds: ['3'], limit: 1 }, filteredReaders);
  const legacyNext = await sliceFeedPage(rank, { genre: 'Drama', excludeIds: ['3'], offset: legacyFirst.nextOffset, limit: 1, version: legacyFirst.version }, filteredReaders);
  assert.deepEqual([first.movies, next.movies], [legacyFirst.movies, legacyNext.movies]);
  assert.deepEqual([first.nextOffset, next.nextOffset], [legacyFirst.nextOffset, legacyNext.nextOffset]);
  assert.deepEqual([first.hasMore, next.hasMore], [legacyFirst.hasMore, legacyNext.hasMore]);
});
