'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const Movie = require('../models/Movie.model');
const { summarizeMovieMedia, getMovieMediaWindow } = require('./movieMedia.service');

test('movie detail returns media counts and scene windows send only requested images', async (t) => {
  const movie = { id: 12, scenes: ['/one.jpg', '', { src: '/two.jpg' }, '/three.jpg'], clips: [] };
  const detail = summarizeMovieMedia(movie);
  assert.deepEqual(detail, { id: 12, mediaCounts: { scenes: 3, clips: 0 } });
  const find = t.mock.method(Movie, 'findOne', () => ({ lean: async () => movie }));
  const first = await getMovieMediaWindow(12, { kind: 'scenes', offset: 0, limit: 2 });
  assert.deepEqual(first.items, [{ index: 0, src: '/one.jpg' }, { index: 1, src: '/two.jpg' }]);
  assert.deepEqual(find.mock.calls[0].arguments, [{ id: 12 }, { _id: 0, scenes: 1 }]);
  const second = await getMovieMediaWindow(12, { kind: 'scenes', offset: 2, limit: 2, version: first.version });
  assert.deepEqual(second.items, [{ index: 2, src: '/three.jpg' }]);
  assert.equal(second.hasMore, false);
});

test('video windows and explicitly opened galleries share the same dense order and version', async (t) => {
  const movie = { clips: [{ src: '/a.mp4', title: { uz: 'A' } }, { src: '' }, '/b.mp4'] };
  t.mock.method(Movie, 'findOne', () => ({ lean: async () => movie }));
  const first = await getMovieMediaWindow(12, { kind: 'clips', offset: 0, limit: 1 });
  const second = await getMovieMediaWindow(12, { kind: 'clips', offset: 1, limit: 1, version: first.version });
  assert.deepEqual(second.items, [{ index: 1, src: '/b.mp4', title: '' }]);
  const gallery = await getMovieMediaWindow(12, { kind: 'clips', view: 'gallery', version: first.version });
  assert.deepEqual(gallery.items, [...first.items, ...second.items]);
  movie.clips.reverse();
  await assert.rejects(getMovieMediaWindow(12, { kind: 'clips', view: 'gallery', version: first.version }), { status: 409 });
});
