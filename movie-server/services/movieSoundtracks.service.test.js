'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const Movie = require('../models/Movie.model');
const Music = require('../models/Music.model');
const Clip = require('../models/Clip.model');
const Concert = require('../models/Concert.model');
const Artist = require('../models/Artist.model');
const { getMovieSoundtrackWindow } = require('./movieSoundtracks.service');

test('music windows read only the selected soundtrack IDs and associated artists in movie order', async (t) => {
  let ids = [9, 3, 9, 8, 6];
  t.mock.method(Movie, 'findOne', () => ({ lean: async () => ({ movieSauntrik: ids }) }));
  const music = t.mock.method(Music, 'find', (query) => ({
    lean: async () => [...query.id.$in].reverse().map((id) => ({ id, title: `Track ${id}`, artistId: [`a${id}`] })),
  }));
  const artists = t.mock.method(Artist, 'find', (query) => ({
    lean: async () => query.id.$in.map((id) => ({ id, name: `Artist ${id}` })),
  }));
  const first = await getMovieSoundtrackWindow(12, { kind: 'music', offset: 0, limit: 2 });
  assert.deepEqual(first.items.map(({ id }) => id), [9, 3]);
  assert.deepEqual(first.items.map(({ artistName }) => artistName), ['Artist a9', 'Artist a3']);
  assert.deepEqual(music.mock.calls[0].arguments[0].id.$in, [9, 3]);
  assert.deepEqual(new Set(artists.mock.calls[0].arguments[0].id.$in), new Set(['a9', 'a3']));
  assert.equal(music.mock.calls[0].arguments[1].audio, undefined);
  const next = await getMovieSoundtrackWindow(12, { kind: 'music', offset: 2, limit: 2, version: first.version });
  assert.deepEqual(next.items.map(({ id }) => id), [8, 6]);
  assert.equal(next.hasMore, false);
  ids = [6, 8, 3, 9];
  await assert.rejects(getMovieSoundtrackWindow(12, { kind: 'music', offset: 2, limit: 2, version: first.version }), { status: 409 });
  assert.equal(music.mock.callCount(), 2);
});

test('video windows preserve clip and concert collision handling and advance past missing cards', async (t) => {
  t.mock.method(Movie, 'findOne', () => ({ lean: async () => ({ movieSauntrikVideo: [4, 2, 7, 8] }) }));
  const clips = t.mock.method(Clip, 'find', (query) => ({
    lean: async () => query.id.$in.filter((id) => [4, 7].includes(id)).map((id) => ({ id, type: 'klip' })),
  }));
  const concerts = t.mock.method(Concert, 'find', (query) => ({
    lean: async () => query.id.$in.filter((id) => [2, 4].includes(id)).map((id) => ({ id })),
  }));
  const first = await getMovieSoundtrackWindow(12, { kind: 'video', offset: 0, limit: 2 });
  assert.deepEqual(first.items.map(({ id, type }) => [id, type]), [[2, 'konsert']]);
  assert.deepEqual(clips.mock.calls[0].arguments[0].id.$in, [4, 2]);
  assert.deepEqual(concerts.mock.calls[0].arguments[0].id.$in, [4, 2]);
  assert.equal(first.nextOffset, 2);
  assert.equal(first.hasMore, true);
  const next = await getMovieSoundtrackWindow(12, { kind: 'video', offset: 2, limit: 2, version: first.version });
  assert.deepEqual(next.items.map(({ id }) => id), [7]);
  assert.equal(next.nextOffset, 4);
  assert.equal(next.hasMore, false);
});

test('missing or malformed legacy soundtrack arrays return an empty window', async (t) => {
  t.mock.method(Movie, 'findOne', () => ({ lean: async () => ({ movieSauntrik: '9' }) }));
  const music = t.mock.method(Music, 'find', () => {
    throw new Error('Empty soundtrack windows must not read the music catalog');
  });
  const result = await getMovieSoundtrackWindow(12, { kind: 'music', offset: 0, limit: 2 });
  assert.deepEqual(result.items, []);
  assert.equal(result.hasMore, false);
  assert.equal(music.mock.callCount(), 0);
});
