'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const express = require('express');
const Movie = require('../models/Movie.model');
const { rankTopRatedMovies } = require('./topRatedMovies.service');

const catalog = [
  { id: 1, categoryName: 'kinolar', ratingImdb: 8, filterGenre: ['Drama'] },
  { id: 2, categoryName: 'animations', ratingKinopoisk: 9, filterGenre: ['Animation'] },
  { id: 3, categoryName: 'worldMovies', ratingNetflix: 9, filterGenre: ['Drama'] },
  { id: 4, categoryName: 'koreaDrama', ratingImdb: 5, ratingNetflix: null },
  { id: 5, categoryName: 'tvSeries', ratingImdb: 6, ratingNetflix: 7 },
];

test('ranks across sections using the highest external score above five', () => {
  assert.deepEqual(rankTopRatedMovies(catalog).map(({ movieId, score }) => [movieId, score]), [
    ['2', 9], ['3', 9], ['1', 8], ['5', 7],
  ]);
});

test('the public top-rated route continues the catalog ranking and keeps the chosen filter', async () => {
  const original = Movie.find;
  const cardReads = [];
  Movie.find = (filter, projection) => {
    const ids = filter.id?.$in;
    if (ids && projection.homeImg) cardReads.push(ids);
    return {
      sort() { return this; },
      lean: async () => ids ? catalog.filter((movie) => ids.includes(movie.id)) : catalog,
    };
  };
  const app = express();
  app.use('/movies', require('../routes/movie.routes'));
  app.use((error, req, res, next) => res.status(error.status || 500).json({ message: error.message }));
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject));
    const url = `http://127.0.0.1:${server.address().port}/movies/top-rated`;
    const fetchPage = async (query) => {
      const response = await fetch(`${url}?${new URLSearchParams(query)}`);
      assert.equal(response.status, 200);
      return (await response.json()).data;
    };
    const start = await fetchPage({ offset: 0, limit: 2 });
    const end = await fetchPage({ offset: start.nextOffset, limit: 2, version: start.version });
    assert.deepEqual([...start.movies, ...end.movies].map(({ id }) => id), [2, 3, 1, 5]);
    const filtered = await fetchPage({ offset: 0, limit: 1, filters: JSON.stringify({ genres: ['Drama'] }) });
    assert.deepEqual(filtered.movies.map(({ id }) => id), [3]);
    assert.deepEqual(cardReads, [[2, 3], [1, 5], [3]]);
  } finally {
    Movie.find = original;
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
  }
});
