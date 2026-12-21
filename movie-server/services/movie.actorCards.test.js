const { test } = require('node:test');
const assert = require('node:assert/strict');
const MovieModel = require('../models/Movie.model');
const movieService = require('./movie.service');

test('artist filmography requests only matching card fields in movie order', async () => {
  const originalFind = MovieModel.find;
  let query;
  let projection;
  MovieModel.find = (filter, fields) => {
    query = filter;
    projection = fields;
    return { sort: () => ({ lean: async () => [{ id: 9, categoryName: 'film', title: { uz: 'Film' } }] }) };
  };
  try {
    const movies = await movieService.getAll({ view: 'home', actorId: '42' });
    assert.deepEqual(query.actors, { $in: ['42', 42] });
    assert.equal(projection.homeImg, 1);
    assert.equal(projection.video, undefined);
    assert.equal(movies[0].id, 9);
  } finally {
    MovieModel.find = originalFind;
  }
});
