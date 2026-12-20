'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildFromEvents, sanitizeLocalHistory, buildAffinityMapFromEvents } = require('./guestAffinityBuilder.service');
const { scoreMoviesBlended } = require('./blending.service');
const { diversifyRecommendations } = require('./diversity.service');

test('single-pass guest history produces the same affinity and ranking inputs as the prior path', () => {
  const nowMs = Date.UTC(2026, 11, 20);
  const localHistory = [
    { m: 1, c: 'forged', r: 0.8, t: nowMs - 3000 },
    { m: 1, c: 'forged', r: 0.9, t: nowMs - 2000 },
    { m: 2, c: 'Drama', r: 0.7, t: nowMs - 1000 },
  ];
  const moviesById = new Map([
    [1, { id: 1, categoryName: 'Drama', filterGenre: ['Drama'], filterCountry: 'US', actors: [5] }],
    [2, { id: 2, categoryName: 'Action', filterGenre: ['Action'], filterCountry: 'US', actors: [6] }],
  ]);
  const oldResult = buildFromEvents(localHistory, { category: 'Drama', moviesById, nowMs });
  const parsed = sanitizeLocalHistory(localHistory, { nowMs });
  assert.equal(parsed.ok, true);
  const nextResult = buildAffinityMapFromEvents(parsed.events, { category: 'Drama', moviesById, nowMs });
  assert.deepEqual(nextResult, {
    affinityMap: oldResult.affinityMap,
    experienceCount: oldResult.experienceCount,
    watchedIds: oldResult.watchedIds,
    appliedEvents: oldResult.appliedEvents,
  });
  assert.deepEqual([...new Set(parsed.events.map((event) => event.m))], [1, 2]);
});

test('old and optimized guest history produce the same final movie order, score and rank', async () => {
  const nowMs = Date.UTC(2026, 11, 20);
  const movies = [
    { id: 1, categoryName: 'Drama', filterGenre: ['Drama'], filterCountry: 'US', actors: [11], rating: 7, like: '20', specs: { year: 2023 } },
    { id: 2, categoryName: 'Drama', filterGenre: ['Drama', 'Romance'], filterCountry: 'KR', actors: [12], rating: 8, like: '30', specs: { year: 2024 } },
    { id: 3, categoryName: 'Drama', filterGenre: ['Thriller'], filterCountry: 'US', actors: [13], rating: 6, like: '10', specs: { year: 2022 } },
    { id: 4, categoryName: 'Drama', filterGenre: ['Romance'], filterCountry: 'TR', actors: [14], rating: 9, like: '40', specs: { year: 2025 } },
  ];
  const history = [
    { m: 1, r: 0.8, t: nowMs - 3000 },
    { m: 1, r: 0.9, t: nowMs - 2000 },
    { m: 2, r: 0.7, t: nowMs - 1000 },
  ];
  const moviesById = new Map(movies.map((movie) => [movie.id, movie]));
  const old = buildFromEvents(history, { category: 'Drama', moviesById, nowMs });
  const parsed = sanitizeLocalHistory(history, { nowMs });
  const optimized = buildAffinityMapFromEvents(parsed.events, { category: 'Drama', moviesById, nowMs });
  const trendingMap = new Map([['1', 0.3], ['2', 0.8], ['3', 0.5], ['4', 0.7]]);
  const rank = async (input) => diversifyRecommendations(await scoreMoviesBlended(movies, {
    category: 'Drama',
    experienceCount: input.experienceCount,
    scoreOptions: { affinityMap: input.affinityMap, watchedIds: input.watchedIds, now: nowMs },
    trendingMap,
  }), { limit: 4 }).map((item, index) => ({ movieId: String(item.movie.id), score: item.score, rank: index + 1 }));
  const oldRank = await rank(old);
  assert.deepEqual(await rank(optimized), oldRank);
  assert.ok(oldRank.length > 1);
});
