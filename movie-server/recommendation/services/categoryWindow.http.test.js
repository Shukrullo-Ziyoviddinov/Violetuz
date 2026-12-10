'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

test('legacy category requests keep their response and Korea paging serves login and guest windows', async () => {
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
    return {
      category: params.category,
      items: [{ movieId: '7' }, { movieId: '3' }],
      movies: params.hydrate ? [{ id: 7 }, { id: 3 }] : [],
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
    const legacy = (await (await fetch(`${base}/actionMovies?limit=2&lazy=1`)).json()).data;
    assert.deepEqual(legacy.movies, [{ id: 7 }, { id: 3 }]);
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
  } finally {
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
    [accountService.getRecommendationsByCategory, guestService.getGuestRecommendationsByCategory, windowService.readCategoryWindow] = originals;
    delete require.cache[require.resolve('../controllers')];
  }
});
