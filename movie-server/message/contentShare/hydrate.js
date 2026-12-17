'use strict';

const Movie = require('../../models/Movie.model');
const Clip = require('../../models/Clip.model');
const Concert = require('../../models/Concert.model');
const Music = require('../../models/Music.model');
const { snapshotMovie, MOVIE_SELECT } = require('./kinds/movie');
const { snapshotClip, CLIP_SELECT, loadArtistNames } = require('./kinds/clip');
const { snapshotConcert, CONCERT_SELECT, loadConcertArtistNames } = require('./kinds/concert');
const { snapshotMusic, MUSIC_SELECT, loadMusicArtistNames } = require('./kinds/music');

const idsOf = (rows, kind) => {
  const ids = [];
  const seen = new Set();
  for (const row of Array.isArray(rows) ? rows : []) {
    const card = row?.contentShare;
    if (String(card?.kind || '') !== kind) continue;
    const n = Number(card.id);
    if (!Number.isInteger(n) || n <= 0 || seen.has(n)) continue;
    seen.add(n);
    ids.push(n);
  }
  return ids;
};

const mergeLive = (card, live) => {
  if (!live) return card;
  return {
    ...card,
    ...live,
    kind: card.kind,
    id: card.id,
    path: live.path || card.path,
  };
};

const paintKind = async (list, kind, load) => {
  const ids = idsOf(list, kind);
  if (!ids.length) return list;
  try {
    const byId = await load(ids);
    return list.map((row) => {
      const card = row?.contentShare;
      if (String(card?.kind || '') !== kind) return row;
      const live = byId.get(String(card.id || ''));
      if (!live) return row;
      return { ...row, contentShare: mergeLive(card, live) };
    });
  } catch {
    return list;
  }
};

const loadMovies = async (ids) => {
  const movies = await Movie.find({ id: { $in: ids } }).select(MOVIE_SELECT).lean();
  const byId = new Map();
  for (const movie of movies) {
    const snap = snapshotMovie(movie);
    if (snap) byId.set(String(snap.id), snap);
  }
  return byId;
};

const loadClips = async (ids) => {
  const clips = await Clip.find({ id: { $in: ids } }).select(CLIP_SELECT).lean();
  const names = await loadArtistNames(clips);
  const byId = new Map();
  for (const clip of clips) {
    const snap = snapshotClip(clip, names);
    if (snap) byId.set(String(snap.id), snap);
  }
  return byId;
};

const loadConcerts = async (ids) => {
  const concerts = await Concert.find({ id: { $in: ids } }).select(CONCERT_SELECT).lean();
  const names = await loadConcertArtistNames(concerts);
  const byId = new Map();
  for (const concert of concerts) {
    const snap = snapshotConcert(concert, names);
    if (snap) byId.set(String(snap.id), snap);
  }
  return byId;
};

const loadTracks = async (ids) => {
  const tracks = await Music.find({ id: { $in: ids } }).select(MUSIC_SELECT).lean();
  const names = await loadMusicArtistNames(tracks);
  const byId = new Map();
  for (const track of tracks) {
    const snap = snapshotMusic(track, names);
    if (snap) byId.set(String(snap.id), snap);
  }
  return byId;
};

const hydrateContentShares = async (rows) => {
  const list = Array.isArray(rows) ? rows : [];
  const withMovies = await paintKind(list, 'movie', loadMovies);
  const withClips = await paintKind(withMovies, 'clip', loadClips);
  const withConcerts = await paintKind(withClips, 'concert', loadConcerts);
  return paintKind(withConcerts, 'music', loadTracks);
};

module.exports = {
  hydrateContentShares,
};
