'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

test('legacy category requests keep their response and paged categories use their own login and guest ranking', async () => {
  const accountService = require('./serve.service');
  const guestService = require('./guestRecommendations.service');
  const windowService = require('./categoryWindow.service');
  const originals = [
    accountService.getRecommendationsByCategory,
    guestService.getGuestRecommendationsByCategory,
    windowService.readCategoryWindow,
  ];
  const requests = [];
  const rank = async (params) => {
    requests.push(params);
    const ids = {
      kinolar: [23, 19],
      worldMovies: [56, 12],
      animations: [84, 29],
      turkishSeries: [61, 34],
      russianMovies: [97, 46],
      tvSeries: [88, 24],
      actionMovies: [73, 16],
      horrorMovies: [62, 31],
      anime: [95, 27],
      adventureMovies: [81, 54],
      romanceMovies: [64, 35],
      retroMovies: [70, 39],
      uzbekMovies: [83, 57],
    }[params.category] || [7, 3];
    return {
      category: params.category,
      items: ids.map((id) => ({ movieId: String(id) })),
      movies: params.hydrate ? ids.map((id) => ({ id })) : [],
    };
  };
  accountService.getRecommendationsByCategory = rank;
  guestService.getGuestRecommendationsByCategory = rank;
  windowService.readCategoryWindow = (ranking, request) => originals[2](
    ranking, request, async (ids) => ids.map((id) => ({ id: Number(id) }))
  );
  const { getByCategory, postGuestByCategory } = require('../controllers');
  const app = express();
  app.use(express.json());
  app.get('/:category', (req, res, next) => {
    req.authUser = { _id: 'fixture-account' };
    return getByCategory(req, res, next);
  });
  app.post('/:category/guest', postGuestByCategory);
  app.use((error, req, res, next) => res.status(error.status || 500).json({ message: error.message }));
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject));
    const base = `http://127.0.0.1:${server.address().port}`;
    const legacy = (await (await fetch(`${base}/uzbekMovies?limit=2&lazy=1`)).json()).data;
    assert.deepEqual(legacy.movies, [{ id: 83 }, { id: 57 }]);
    assert.equal(requests[0].lazy, '1');
    assert.equal(requests[0].limit, '2');

    const first = (await (await fetch(`${base}/koreaDrama?offset=0&limit=1`)).json()).data;
    assert.deepEqual(first.movies.map((movie) => movie.id), [7]);
    assert.equal(requests[1].userId, 'fixture-account');
    assert.equal(requests[1].hydrate, false);
    const history = [{ m: 41, c: 'koreaDrama', r: 0.8, t: Date.now() }];
    const guest = (await (await fetch(`${base}/koreaDrama/guest`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ localHistory: history, offset: first.nextOffset, limit: 1, version: first.version }),
    })).json()).data;
    assert.deepEqual(guest.movies.map((movie) => movie.id), [3]);
    assert.deepEqual(requests[2].localHistory, history);

    const familyFirst = (await (await fetch(`${base}/kinolar?offset=0&limit=1`)).json()).data;
    assert.deepEqual(familyFirst.movies.map((movie) => movie.id), [23]);
    const familyNext = (await (await fetch(
      `${base}/kinolar?offset=${familyFirst.nextOffset}&limit=1&version=${familyFirst.version}`
    )).json()).data;
    assert.deepEqual(familyNext.movies.map((movie) => movie.id), [19]);
    assert.deepEqual(requests.slice(3, 5).map(({ userId, category }) => ({ userId, category })), [
      { userId: 'fixture-account', category: 'kinolar' },
      { userId: 'fixture-account', category: 'kinolar' },
    ]);
    const familyHistory = [{ m: 41, c: 'kinolar', r: 0.8, t: Date.now() }];
    const familyGuest = (await (await fetch(`${base}/kinolar/guest`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ localHistory: familyHistory, offset: 0, limit: 1 }),
    })).json()).data;
    assert.deepEqual(familyGuest.movies.map((movie) => movie.id), [23]);
    assert.equal(requests[5].category, 'kinolar');
    assert.deepEqual(requests[5].localHistory, familyHistory);

    const worldFirst = (await (await fetch(`${base}/worldMovies?offset=0&limit=1`)).json()).data;
    assert.deepEqual(worldFirst.movies.map((movie) => movie.id), [56]);
    const worldNext = (await (await fetch(
      `${base}/worldMovies?offset=${worldFirst.nextOffset}&limit=1&version=${worldFirst.version}`
    )).json()).data;
    assert.deepEqual(worldNext.movies.map((movie) => movie.id), [12]);
    assert.deepEqual(requests.slice(6).map(({ userId, category }) => ({ userId, category })), [
      { userId: 'fixture-account', category: 'worldMovies' },
      { userId: 'fixture-account', category: 'worldMovies' },
    ]);
    assert.notEqual(worldFirst.version, familyFirst.version);

    const cartoons = (await (await fetch(`${base}/animations?offset=0&limit=1`)).json()).data;
    const moreCartoons = (await (await fetch(
      `${base}/animations?offset=${cartoons.nextOffset}&limit=1&version=${cartoons.version}`
    )).json()).data;
    assert.deepEqual([...cartoons.movies, ...moreCartoons.movies].map(({ id }) => id), [84, 29]);
    assert.notEqual(cartoons.version, worldFirst.version);
    const cartoonHistory = [{ m: 84, c: 'animations', r: 0.8, t: Date.now() }];
    const guestCartoons = (await (await fetch(`${base}/animations/guest`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ localHistory: cartoonHistory, offset: 0, limit: 1 }),
    })).json()).data;
    assert.deepEqual(guestCartoons.movies.map(({ id }) => id), [84]);
    assert.deepEqual(requests.slice(8, 10).map(({ userId, category }) => ({ userId, category })), [
      { userId: 'fixture-account', category: 'animations' },
      { userId: 'fixture-account', category: 'animations' },
    ]);
    assert.equal(requests[10].category, 'animations');
    assert.deepEqual(requests[10].localHistory, cartoonHistory);

    const turkish = (await (await fetch(`${base}/turkishSeries?offset=0&limit=1`)).json()).data;
    const turkishNext = (await (await fetch(
      `${base}/turkishSeries?offset=${turkish.nextOffset}&limit=1&version=${turkish.version}`
    )).json()).data;
    const guestHistory = [{ m: 61, c: 'turkishSeries', r: 0.8, t: Date.now() }];
    const turkishGuest = (await (await fetch(`${base}/turkishSeries/guest`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ localHistory: guestHistory, offset: 0, limit: 1 }),
    })).json()).data;
    assert.deepEqual([...turkish.movies, ...turkishNext.movies].map(({ id }) => id), [61, 34]);
    assert.deepEqual(turkishGuest.movies.map(({ id }) => id), [61]);
    assert.notEqual(turkish.version, cartoons.version);
    assert.equal(requests[11].category, 'turkishSeries');
    assert.equal(requests[11].userId, 'fixture-account');
    assert.equal(requests[12].category, 'turkishSeries');
    assert.equal(requests[12].userId, 'fixture-account');
    assert.equal(requests[13].category, 'turkishSeries');
    assert.deepEqual(requests[13].localHistory, guestHistory);

    const russian = (await (await fetch(`${base}/russianMovies?offset=0&limit=1`)).json()).data;
    const russianNext = (await (await fetch(
      `${base}/russianMovies?offset=${russian.nextOffset}&limit=1&version=${russian.version}`
    )).json()).data;
    assert.deepEqual([...russian.movies, ...russianNext.movies].map(({ id }) => id), [97, 46]);
    assert.notEqual(russian.version, turkish.version);
    assert.deepEqual(requests.slice(14, 16).map(({ userId, category }) => ({ userId, category })), [
      { userId: 'fixture-account', category: 'russianMovies' },
      { userId: 'fixture-account', category: 'russianMovies' },
    ]);

    const series = (await (await fetch(`${base}/tvSeries?offset=0&limit=1`)).json()).data;
    const seriesNext = (await (await fetch(
      `${base}/tvSeries?offset=${series.nextOffset}&limit=1&version=${series.version}`
    )).json()).data;
    assert.deepEqual([...series.movies, ...seriesNext.movies].map(({ id }) => id), [88, 24]);
    assert.notEqual(series.version, turkish.version);
    assert.deepEqual(requests.slice(16, 18).map(({ userId, category }) => ({ userId, category })), [
      { userId: 'fixture-account', category: 'tvSeries' },
      { userId: 'fixture-account', category: 'tvSeries' },
    ]);

    const action = (await (await fetch(`${base}/actionMovies?offset=0&limit=1`)).json()).data;
    const actionNext = (await (await fetch(
      `${base}/actionMovies?offset=${action.nextOffset}&limit=1&version=${action.version}`
    )).json()).data;
    assert.deepEqual([...action.movies, ...actionNext.movies].map(({ id }) => id), [73, 16]);
    assert.notEqual(action.version, series.version);
    assert.deepEqual(requests.slice(18, 20).map(({ userId, category }) => ({ userId, category })), [
      { userId: 'fixture-account', category: 'actionMovies' },
      { userId: 'fixture-account', category: 'actionMovies' },
    ]);
    const horror = (await (await fetch(`${base}/horrorMovies?offset=0&limit=1`)).json()).data;
    const horrorNext = (await (await fetch(
      `${base}/horrorMovies?offset=${horror.nextOffset}&limit=1&version=${horror.version}`
    )).json()).data;
    assert.deepEqual([...horror.movies, ...horrorNext.movies].map(({ id }) => id), [62, 31]);
    assert.notEqual(horror.version, action.version);
    assert.deepEqual(requests.slice(20, 22).map(({ userId, category }) => ({ userId, category })), [
      { userId: 'fixture-account', category: 'horrorMovies' },
      { userId: 'fixture-account', category: 'horrorMovies' },
    ]);
    const anime = (await (await fetch(`${base}/anime?offset=0&limit=1`)).json()).data;
    const animeNext = (await (await fetch(
      `${base}/anime?offset=${anime.nextOffset}&limit=1&version=${anime.version}`
    )).json()).data;
    assert.deepEqual([...anime.movies, ...animeNext.movies].map(({ id }) => id), [95, 27]);
    assert.notEqual(anime.version, cartoons.version);
    assert.deepEqual(requests.slice(22, 24).map(({ userId, category }) => ({ userId, category })), [
      { userId: 'fixture-account', category: 'anime' },
      { userId: 'fixture-account', category: 'anime' },
    ]);
    const adventure = (await (await fetch(`${base}/adventureMovies?offset=0&limit=1`)).json()).data;
    const adventureNext = (await (await fetch(
      `${base}/adventureMovies?offset=${adventure.nextOffset}&limit=1&version=${adventure.version}`
    )).json()).data;
    assert.deepEqual([...adventure.movies, ...adventureNext.movies].map(({ id }) => id), [81, 54]);
    assert.notEqual(adventure.version, anime.version);
    assert.deepEqual(requests.slice(24, 26).map(({ userId, category }) => ({ userId, category })), [
      { userId: 'fixture-account', category: 'adventureMovies' },
      { userId: 'fixture-account', category: 'adventureMovies' },
    ]);
    const romance = (await (await fetch(`${base}/romanceMovies?offset=0&limit=1`)).json()).data;
    const romanceNext = (await (await fetch(
      `${base}/romanceMovies?offset=${romance.nextOffset}&limit=1&version=${romance.version}`
    )).json()).data;
    assert.deepEqual([...romance.movies, ...romanceNext.movies].map(({ id }) => id), [64, 35]);
    assert.notEqual(romance.version, adventure.version);
    assert.deepEqual(requests.slice(26, 28).map(({ userId, category }) => ({ userId, category })), [
      { userId: 'fixture-account', category: 'romanceMovies' },
      { userId: 'fixture-account', category: 'romanceMovies' },
    ]);
    const retro = (await (await fetch(`${base}/retroMovies?offset=0&limit=1`)).json()).data;
    const retroNext = (await (await fetch(
      `${base}/retroMovies?offset=${retro.nextOffset}&limit=1&version=${retro.version}`
    )).json()).data;
    assert.deepEqual([...retro.movies, ...retroNext.movies].map(({ id }) => id), [70, 39]);
    assert.notEqual(retro.version, romance.version);
    assert.deepEqual(requests.slice(28, 30).map(({ userId, category }) => ({ userId, category })), [
      { userId: 'fixture-account', category: 'retroMovies' },
      { userId: 'fixture-account', category: 'retroMovies' },
    ]);
    const uzbek = (await (await fetch(`${base}/uzbekMovies?offset=0&limit=1`)).json()).data;
    const uzbekNext = (await (await fetch(
      `${base}/uzbekMovies?offset=${uzbek.nextOffset}&limit=1&version=${uzbek.version}`
    )).json()).data;
    assert.deepEqual([...uzbek.movies, ...uzbekNext.movies].map(({ id }) => id), [83, 57]);
    assert.notEqual(uzbek.version, retro.version);
    assert.deepEqual(requests.slice(30).map(({ userId, category }) => ({ userId, category })), [
      { userId: 'fixture-account', category: 'uzbekMovies' },
      { userId: 'fixture-account', category: 'uzbekMovies' },
    ]);
  } finally {
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
    [accountService.getRecommendationsByCategory, guestService.getGuestRecommendationsByCategory, windowService.readCategoryWindow] = originals;
    delete require.cache[require.resolve('../controllers')];
  }
});

test('background SWR refresh does not break an active horizontal scroll version, while unknown versions still 409', async () => {
  const accountService = require('./serve.service');
  const windowService = require('./categoryWindow.service');
  const originalAccount = accountService.getRecommendationsByCategory;
  const originalWindow = windowService.readCategoryWindow;

  let currentIds = [10, 20, 30];
  let previousIds = null;
  accountService.getRecommendationsByCategory = async (params) => ({
    category: params.category,
    items: currentIds.map((id) => ({ movieId: String(id) })),
    ...(previousIds ? { previousStaleItems: previousIds.map((id) => ({ movieId: String(id) })) } : {}),
  });
  windowService.readCategoryWindow = (ranking, request) => originalWindow(
    ranking, request, async (ids) => ids.map((id) => ({ id: Number(id) }))
  );

  delete require.cache[require.resolve('../controllers')];
  const { getByCategory } = require('../controllers');
  const app = express();
  app.get('/:category', (req, res, next) => {
    req.authUser = { _id: 'swr-user' };
    return getByCategory(req, res, next);
  });
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ message: error.message }));
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject));
    const base = `http://127.0.0.1:${server.address().port}`;

    const page1 = (await (await fetch(`${base}/koreaDrama?offset=0&limit=1`)).json()).data;
    assert.deepEqual(page1.movies.map((m) => m.id), [10]);

    // Simulate background SWR precompute updating DB from [10,20,30] -> [30,10,20]
    previousIds = [10, 20, 30];
    currentIds = [30, 10, 20];

    // Active horizontal scroll with page1.version continues seamlessly from [10,20,30]
    const page2 = await fetch(`${base}/koreaDrama?offset=1&limit=2&version=${page1.version}`);
    assert.equal(page2.status, 200);
    const page2Data = (await page2.json()).data;
    assert.deepEqual(page2Data.movies.map((m) => m.id), [20, 30]);

    // Truly unknown version still returns 409
    const unknown = await fetch(`${base}/koreaDrama?offset=1&limit=1&version=unknown-version`);
    assert.equal(unknown.status, 409);

    // Fresh F5 load (offset=0, no version) gets the updated [30,10,20] ranking
    const freshLoad = (await (await fetch(`${base}/koreaDrama?offset=0&limit=2`)).json()).data;
    assert.deepEqual(freshLoad.movies.map((m) => m.id), [30, 10]);
  } finally {
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
    accountService.getRecommendationsByCategory = originalAccount;
    windowService.readCategoryWindow = originalWindow;
    delete require.cache[require.resolve('../controllers')];
  }
});
