'use strict';

const collections = require('../config/collections');
const { parseShortCatalogId } = require('../utils/keys');

const movieType = collections.existing.shortsVideos.type;
const musicShortType = collections.existing.musicShorts.type;
const movieCollection = collections.existing.shortsVideos.name;
const musicShortCollection = collections.existing.musicShorts.name;
const moviesCollection = collections.existing.movies.name;
const musicCollection = collections.existing.music.name;
const clipsCollection = collections.existing.clips.name;
const concertsCollection = collections.existing.concerts.name;
const artistsCollection = collections.existing.artists.name;

/**
 * @param {import('mongodb').Collection} collection
 * @param {number[]} ids
 * @param {{ error: Function }|Console} logger
 * @param {object} [projection]
 */
const loadByIds = async (collection, ids, logger, projection) => {
  const found = new Map();
  const uniqueIds = [...new Set((ids || []).filter((v) => v != null))];
  if (!uniqueIds.length) return found;
  try {
    const cursor = projection
      ? collection.find({ id: { $in: uniqueIds } }, { projection })
      : collection.find({ id: { $in: uniqueIds } });
    const docs = await cursor.toArray();
    for (let i = 0; i < docs.length; i += 1) {
      const doc = docs[i];
      if (!doc || doc.id == null) continue;
      const { _id, ...rest } = doc;
      const key = typeof doc.id === 'number' ? doc.id : String(doc.id);
      found.set(key, rest);
      if (Number.isFinite(Number(doc.id))) {
        found.set(Number(doc.id), rest);
      }
      found.set(String(doc.id), rest);
    }
  } catch (error) {
    logger.error(
      'shorts-reco hydrate failed',
      error && error.message ? error.message : error
    );
  }
  return found;
};

const normalizeLocalized = (value) => {
  if (!value) return { uz: '', ru: '' };
  if (typeof value === 'string') return { uz: value, ru: value };
  return {
    uz: value.uz || value.ru || value.en || '',
    ru: value.ru || value.uz || value.en || '',
  };
};

const artistIdsOf = (artistId) => {
  if (Array.isArray(artistId)) {
    return artistId.map((v) => (v == null ? '' : String(v).trim())).filter(Boolean);
  }
  if (artistId == null) return [];
  const s = String(artistId).trim();
  return s ? [s] : [];
};

const formatArtistNames = (artistId, artistMap) => {
  const names = artistIdsOf(artistId)
    .map((id) => {
      const row = artistMap.get(id);
      if (!row || !row.name) return '';
      if (typeof row.name === 'string') return row.name.trim();
      return String(row.name.uz || row.name.ru || row.name.en || '').trim();
    })
    .filter(Boolean);
  return names.join(' & ');
};

const resolveMovieShortDoc = (doc, movieMetaMap, musicMetaMap, videoMetaMap) => {
  let next = doc.type ? doc : { ...doc, type: movieType };
  if (next.movieId != null) {
    const movie = movieMetaMap.get(Number(next.movieId)) || movieMetaMap.get(String(next.movieId));
    if (movie) {
      next = {
        ...next,
        title: movie.title,
        homeImg: movie.homeImg,
        rating: movie.rating,
        specs: movie.specs,
        filterGenre: movie.filterGenre || next.filterGenre,
        filterCountry: movie.filterCountry || next.filterCountry,
      };
    }
  }
  if (next.musics && !next.musics.music && !next.musics.img) {
    const { musicId, videoId } = next.musics;
    const musicItem =
      musicId != null
        ? musicMetaMap.get(Number(musicId)) || musicMetaMap.get(String(musicId))
        : null;
    const videoItem =
      videoId != null
        ? videoMetaMap.get(Number(videoId)) || videoMetaMap.get(String(videoId))
        : null;
    if (musicItem || videoItem) {
      next = {
        ...next,
        musics: {
          musicId,
          videoId,
          music: musicItem ? musicItem.audio || '' : '',
          video: videoItem ? videoItem.video || '' : '',
          img: (musicItem && musicItem.img) || (videoItem && videoItem.img) || '',
          title: normalizeLocalized(
            (musicItem && musicItem.title) || (videoItem && videoItem.title)
          ),
        },
      };
    }
  }
  return next;
};

const resolveMusicShortDoc = (doc, musicMetaMap, clipMetaMap, concertMetaMap, artistMap) => {
  const next = doc.type ? doc : { ...doc, type: musicShortType };
  if (next.musicId == null) return next;
  const ct = next.contentType || 'music';
  const source =
    ct === 'klip' ? clipMetaMap : ct === 'konsert' ? concertMetaMap : musicMetaMap;
  const musicItem = source.get(Number(next.musicId)) || source.get(String(next.musicId));
  if (!musicItem) return next;
  const fromIds = formatArtistNames(musicItem.artistId, artistMap);
  const artist = fromIds
    ? { uz: fromIds, ru: fromIds }
    : musicItem.artist && !Array.isArray(musicItem.artist)
      ? normalizeLocalized(musicItem.artist)
      : { uz: '', ru: '' };
  return {
    ...next,
    title: normalizeLocalized(musicItem.title),
    artist,
    musicImg: musicItem.img || '',
    artistId: musicItem.artistId || next.artistId,
  };
};

/**
 * Attaches the stored short (with resolved movie/music/clip/concert/artist meta)
 * so the client can render and play it without loading full catalogs.
 * Scoring never reads these documents.
 * @param {import('mongoose').Connection|import('mongodb').Db} connection
 * @param {{ error: Function }|Console} [logger]
 */
const createHydrator = (connection, logger = console) => {
  /**
   * @param {object[]} items
   */
  return async (items) => {
    const list = items || [];
    const movieShortIds = [];
    const musicShortIds = [];
    for (let i = 0; i < list.length; i += 1) {
      const parsed = parseShortCatalogId(list[i] && list[i].shortId);
      if (!parsed) continue;
      if (parsed.type === movieType) movieShortIds.push(parsed.numericId);
      else musicShortIds.push(parsed.numericId);
    }

    const [movieShortsMap, musicShortsMap] = await Promise.all([
      loadByIds(connection.collection(movieCollection), movieShortIds, logger),
      loadByIds(connection.collection(musicShortCollection), musicShortIds, logger),
    ]);

    // Collect referenced metadata IDs in one pass
    const movieIds = [];
    const musicIds = [];
    const clipIds = [];
    const concertIds = [];
    const videoRefIds = [];

    for (const doc of movieShortsMap.values()) {
      if (doc.movieId != null) movieIds.push(Number(doc.movieId));
      if (doc.musics && !doc.musics.music && !doc.musics.img) {
        if (doc.musics.musicId != null) musicIds.push(Number(doc.musics.musicId));
        if (doc.musics.videoId != null) videoRefIds.push(Number(doc.musics.videoId));
      }
    }
    for (const doc of musicShortsMap.values()) {
      if (doc.musicId == null) continue;
      const numId = Number(doc.musicId);
      const ct = doc.contentType || 'music';
      if (ct === 'klip') clipIds.push(numId);
      else if (ct === 'konsert') concertIds.push(numId);
      else musicIds.push(numId);
    }

    const [movieMetaMap, musicMetaMap, clipMetaMap, concertMetaMap] = await Promise.all([
      loadByIds(
        connection.collection(moviesCollection),
        movieIds,
        logger,
        { id: 1, title: 1, homeImg: 1, rating: 1, specs: 1, filterGenre: 1, filterCountry: 1 }
      ),
      loadByIds(
        connection.collection(musicCollection),
        musicIds,
        logger,
        { id: 1, title: 1, img: 1, audio: 1, artistId: 1, artist: 1 }
      ),
      loadByIds(
        connection.collection(clipsCollection),
        [...clipIds, ...videoRefIds],
        logger,
        { id: 1, title: 1, img: 1, video: 1, artistId: 1, artist: 1 }
      ),
      loadByIds(
        connection.collection(concertsCollection),
        [...concertIds, ...videoRefIds],
        logger,
        { id: 1, title: 1, img: 1, video: 1, artistId: 1, artist: 1 }
      ),
    ]);

    const videoMetaMap = new Map();
    for (const [k, v] of concertMetaMap.entries()) videoMetaMap.set(k, v);
    for (const [k, v] of clipMetaMap.entries()) videoMetaMap.set(k, v);

    const artistIds = [];
    for (const doc of musicShortsMap.values()) {
      const ct = doc.contentType || 'music';
      const source = ct === 'klip' ? clipMetaMap : ct === 'konsert' ? concertMetaMap : musicMetaMap;
      const m = doc.musicId != null ? source.get(Number(doc.musicId)) : null;
      const rawIds = m && m.artistId ? m.artistId : doc.artistId;
      for (const aId of artistIdsOf(rawIds)) artistIds.push(aId);
    }
    const artistMap = await loadByIds(
      connection.collection(artistsCollection),
      artistIds,
      logger,
      { id: 1, name: 1 }
    );

    return list.map((item) => {
      const parsed = parseShortCatalogId(item && item.shortId);
      if (!parsed) return { ...item, short: null };
      if (parsed.type === movieType) {
        const raw = movieShortsMap.get(parsed.numericId);
        return {
          ...item,
          short: raw ? resolveMovieShortDoc(raw, movieMetaMap, musicMetaMap, videoMetaMap) : null,
        };
      }
      const raw = musicShortsMap.get(parsed.numericId);
      return {
        ...item,
        short: raw
          ? resolveMusicShortDoc(raw, musicMetaMap, clipMetaMap, concertMetaMap, artistMap)
          : null,
      };
    });
  };
};

module.exports = {
  createHydrator,
};
