'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const Movie = require('../models/Movie.model');
const { summarizeMovieSeasons, getMovieEpisodeWindow } = require('./movieEpisodes.service');

test('episode summary exposes language counts and the server windows preserve global numbering', async (t) => {
  const seasons = [
    { seasonNumber: 2, title: { uz: 'Mavsum 2' }, episodes: [
      { uz: '/u3.mp4', ru: '/r2.mp4' },
      { uz: 'none', ru: '/r3.mp4' },
      { uz: '/u4.mp4', ru: '' },
      { uz: '/u5.mp4', ru: '/r4.mp4' },
    ] },
    { seasonNumber: 1, episodes: [
      { uz: '/u1.mp4', ru: '' },
      { uz: '/u2.mp4', ru: '/r1.mp4' },
    ] },
  ];
  const summary = summarizeMovieSeasons(seasons);
  assert.deepEqual(summary.map(({ episodeCounts }) => episodeCounts), [{ uz: 3, ru: 3 }, { uz: 2, ru: 1 }]);
  assert.equal(JSON.stringify(summary).includes('.mp4'), false);
  const find = t.mock.method(Movie, 'findOne', () => ({ lean: async () => ({ seasons }) }));
  const first = await getMovieEpisodeWindow(12, { season: 2, lang: 'uz', offset: 0, limit: 2 });
  assert.deepEqual(first.items, [
    { episodeNumber: 3, videoSrc: '/u3.mp4' },
    { episodeNumber: 4, videoSrc: '/u4.mp4' },
  ]);
  assert.equal(first.total, 3);
  assert.deepEqual(find.mock.calls[0].arguments, [{ id: 12 }, { _id: 0, seasons: 1 }]);
  const next = await getMovieEpisodeWindow(12, { season: 2, lang: 'uz', offset: 2, limit: 2, version: first.version });
  assert.deepEqual(next.items, [{ episodeNumber: 5, videoSrc: '/u5.mp4' }]);
  assert.equal(next.hasMore, false);
  const russian = await getMovieEpisodeWindow(12, { season: 2, lang: 'ru', offset: 0, limit: 2 });
  assert.deepEqual(russian.items, [
    { episodeNumber: 2, videoSrc: '/r2.mp4' },
    { episodeNumber: 3, videoSrc: '/r3.mp4' },
  ]);
  seasons[0].episodes[0].uz = '/u3-new.mp4';
  await assert.rejects(getMovieEpisodeWindow(12, { season: 2, lang: 'uz', offset: 2, limit: 2, version: first.version }), { status: 409 });
});

test('legacy repeated or malformed season records do not create duplicate rows or gaps in numbering', async (t) => {
  const seasons = [
    null,
    { seasonNumber: null, episodes: [{ uz: '/unused.mp4' }] },
    { seasonNumber: 1, title: { uz: 'One' }, episodes: [{ uz: '/u1.mp4' }] },
    { seasonNumber: '1', episodes: [{ uz: ' none ', ru: '/r1.mp4' }, { uz: '/u2.mp4' }] },
    { seasonNumber: 2, episodes: [{ uz: '/u3.mp4' }] },
    { seasonNumber: 3, episodes: [] },
  ];
  assert.deepEqual(summarizeMovieSeasons(seasons).map(({ seasonNumber, episodeCounts }) => [seasonNumber, episodeCounts]), [
    [1, { uz: 2, ru: 1 }], [2, { uz: 1, ru: 0 }],
  ]);
  t.mock.method(Movie, 'findOne', () => ({ lean: async () => ({ seasons }) }));
  const first = await getMovieEpisodeWindow(12, { season: 1, lang: 'uz', offset: 0, limit: 2 });
  assert.deepEqual(first.items, [
    { episodeNumber: 1, videoSrc: '/u1.mp4' }, { episodeNumber: 2, videoSrc: '/u2.mp4' },
  ]);
  const second = await getMovieEpisodeWindow(12, { season: 2, lang: 'uz', offset: 0, limit: 2 });
  assert.deepEqual(second.items, [{ episodeNumber: 3, videoSrc: '/u3.mp4' }]);
});
