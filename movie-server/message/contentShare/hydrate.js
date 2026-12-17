'use strict';

const Movie = require('../../models/Movie.model');
const { snapshotMovie, MOVIE_SELECT } = require('./kinds/movie');

const movieIdsOf = (rows) => {
  const ids = [];
  const seen = new Set();
  for (const row of Array.isArray(rows) ? rows : []) {
    const card = row?.contentShare;
    if (String(card?.kind || '') !== 'movie') continue;
    const n = Number(card.id);
    if (!Number.isInteger(n) || n <= 0 || seen.has(n)) continue;
    seen.add(n);
    ids.push(n);
  }
  return ids;
};

const mergeMovie = (card, live) => {
  if (!live) return card;
  return {
    ...card,
    ...live,
    kind: 'movie',
    id: card.id,
    path: live.path || card.path,
  };
};

const hydrateContentShares = async (rows) => {
  const list = Array.isArray(rows) ? rows : [];
  const ids = movieIdsOf(list);
  if (!ids.length) return list;
  try {
    const movies = await Movie.find({ id: { $in: ids } }).select(MOVIE_SELECT).lean();
    const byId = new Map();
    for (const movie of movies) {
      const snap = snapshotMovie(movie);
      if (snap) byId.set(String(snap.id), snap);
    }
    return list.map((row) => {
      const card = row?.contentShare;
      if (String(card?.kind || '') !== 'movie') return row;
      const live = byId.get(String(card.id || ''));
      if (!live) return row;
      return { ...row, contentShare: mergeMovie(card, live) };
    });
  } catch {
    return list;
  }
};

module.exports = {
  hydrateContentShares,
};
