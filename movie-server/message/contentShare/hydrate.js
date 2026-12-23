'use strict';

const Movie = require('../../models/Movie.model');
const Triller = require('../../models/Triller.model');
const ShortVideo = require('../../models/ShortVideo.model');
const MusicShort = require('../../models/MusicShort.model');
const Post = require('../../posts/Post.model');
const Channel = require('../../models/Channel.model');
const Clip = require('../../models/Clip.model');
const Concert = require('../../models/Concert.model');
const Music = require('../../models/Music.model');
const Album = require('../../models/Album.model');
const { MusicMix, MusicMixShare } = require('../../music-mixes/models');
const { normalizeMixContentType } = require('../../music-mixes/contentType');
const { snapshotMovie, MOVIE_SELECT } = require('./kinds/movie');
const { parseTrailerKey, snapshotTrailer, MOVIE_TRAILER_SELECT } = require('./kinds/trailer');
const { snapshotTriller, TRILLER_SELECT } = require('./kinds/triller');
const { snapshotShort, SHORT_VIDEO_SELECT, MUSIC_SHORT_SELECT } = require('./kinds/shorts');
const { snapshotPost, POST_SELECT, CHANNEL_SELECT } = require('./kinds/post');
const { snapshotChannel, CHANNEL_SHARE_SELECT } = require('./kinds/channel');
const { snapshotClip, CLIP_SELECT, loadArtistNames } = require('./kinds/clip');
const { snapshotConcert, CONCERT_SELECT, loadConcertArtistNames } = require('./kinds/concert');
const { snapshotMusic, MUSIC_SELECT, loadMusicArtistNames } = require('./kinds/music');
const { snapshotAlbum, ALBUM_SELECT, loadAlbumArtistNames } = require('./kinds/album');
const { snapshotMusicMix, trackIdsOf, idsFromRows } = require('./kinds/musicMix');
const { snapshotClipMix, clipIdsOf } = require('./kinds/clipMix');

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

const tokensOf = (rows, kind) => {
  const ids = [];
  const seen = new Set();
  for (const row of Array.isArray(rows) ? rows : []) {
    const card = row?.contentShare;
    if (String(card?.kind || '') !== kind) continue;
    const id = String(card?.id || '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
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

const paintKind = async (list, kind, load, { tokens = false } = {}) => {
  const ids = tokens ? tokensOf(list, kind) : idsOf(list, kind);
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

const loadTrailers = async (keys) => {
  const parsed = [];
  const movieIds = [];
  const seenMovies = new Set();
  for (const rawKey of keys) {
    const entry = parseTrailerKey(rawKey);
    if (!entry) continue;
    parsed.push(entry);
    if (!seenMovies.has(entry.movieId)) {
      seenMovies.add(entry.movieId);
      movieIds.push(entry.movieId);
    }
  }
  if (!movieIds.length) return new Map();
  const movies = await Movie.find({ id: { $in: movieIds } }).select(MOVIE_TRAILER_SELECT).lean();
  const movieById = new Map();
  for (const movie of movies) {
    movieById.set(Number(movie.id), movie);
  }
  const byId = new Map();
  for (const entry of parsed) {
    const movie = movieById.get(entry.movieId);
    if (!movie) continue;
    const list = Array.isArray(movie.trailersVideo) ? movie.trailersVideo : [];
    const trailer = list.find((item) => Number(item?.id) === entry.trailerId);
    if (!trailer) continue;
    const snap = snapshotTrailer(movie, trailer);
    if (snap) byId.set(String(snap.id), snap);
  }
  return byId;
};

const loadTrillers = async (ids) => {
  const trillers = await Triller.find({ id: { $in: ids } }).select(TRILLER_SELECT).lean();
  const byId = new Map();
  for (const triller of trillers) {
    const snap = snapshotTriller(triller);
    if (snap) byId.set(String(snap.id), snap);
  }
  return byId;
};

const loadShorts = async (ids) => {
  const [movieShorts, musicShorts] = await Promise.all([
    ShortVideo.find({ id: { $in: ids } }).select(SHORT_VIDEO_SELECT).lean(),
    MusicShort.find({ id: { $in: ids } }).select(MUSIC_SHORT_SELECT).lean(),
  ]);
  const rows = [...movieShorts, ...musicShorts];
  if (!rows.length) return new Map();
  const byId = new Map();
  for (const row of rows) {
    const snap = snapshotShort(row);
    if (snap) byId.set(String(snap.id), snap);
  }
  return byId;
};

const loadPosts = async (ids) => {
  const posts = await Post.find({ id: { $in: ids } }).select(POST_SELECT).lean();
  if (!posts.length) return new Map();
  const channelIds = [...new Set(posts.map((post) => String(post?.channelId || '').trim()).filter(Boolean))];
  const channels = channelIds.length
    ? await Channel.find({ id: { $in: channelIds } }).select(CHANNEL_SELECT).lean()
    : [];
  const channelById = new Map(channels.map((channel) => [String(channel.id), channel]));
  const byId = new Map();
  for (const post of posts) {
    const snap = snapshotPost(post, channelById.get(String(post.channelId || '').trim()) || null);
    if (snap) byId.set(String(snap.id), snap);
  }
  return byId;
};

const loadChannels = async (ids) => {
  const channels = await Channel.find({ id: { $in: ids } }).select(CHANNEL_SHARE_SELECT).lean();
  const byId = new Map();
  for (const channel of channels) {
    const snap = snapshotChannel(channel);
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

const loadAlbums = async (ids) => {
  const albums = await Album.find({ id: { $in: ids } }).select(ALBUM_SELECT).lean();
  const names = await loadAlbumArtistNames(albums);
  const byId = new Map();
  for (const album of albums) {
    const snap = snapshotAlbum(album, names);
    if (snap) byId.set(String(snap.id), snap);
  }
  return byId;
};

const mixCoverKey = (userId, contentType, genre) => (
  `${String(userId || '')}:${normalizeMixContentType(contentType)}:${String(genre || '').trim().toLowerCase()}`
);

const loadMusicMixes = async (tokens) => {
  const shares = await MusicMixShare.find({ token: { $in: tokens } }).lean();
  const ownerIds = [...new Set(shares.map((share) => share.ownerUserId).filter(Boolean))];
  const mixRows = ownerIds.length
    ? await MusicMix.find({
      userId: { $in: ownerIds },
      $or: [{ contentType: 'music' }, { contentType: { $exists: false } }],
    }).select({ userId: 1, genre: 1, contentType: 1, contentId: 1, position: 1 }).sort({ position: 1 }).lean()
    : [];
  const mixByKey = new Map();
  for (const row of mixRows) {
    const key = mixCoverKey(row.userId, row.contentType, row.genre);
    if (!mixByKey.has(key)) mixByKey.set(key, []);
    mixByKey.get(key).push(row);
  }
  const idsOfShare = (share) => {
    const live = mixByKey.get(mixCoverKey(share.ownerUserId, share.contentType, share.genre)) || [];
    const ids = idsFromRows(live.length ? live : share.tracks, share.leadId);
    return ids.length ? ids : trackIdsOf(share);
  };
  const allIds = [];
  const seenIds = new Set();
  for (const share of shares) {
    if (normalizeMixContentType(share?.contentType) !== 'music') continue;
    for (const id of idsOfShare(share)) {
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      allIds.push(id);
    }
  }
  const tracks = allIds.length
    ? await Music.find({ id: { $in: allIds } }).select('id img').lean()
    : [];
  const imgById = new Map();
  for (const track of tracks) {
    const img = String(track?.img || '').trim();
    if (img) imgById.set(String(track.id), img);
  }
  const byId = new Map();
  for (const share of shares) {
    if (normalizeMixContentType(share?.contentType) !== 'music') continue;
    const covers = [];
    const seenImg = new Set();
    for (const id of idsOfShare(share)) {
      const img = imgById.get(String(id));
      if (!img || seenImg.has(img)) continue;
      seenImg.add(img);
      covers.push(img);
      if (covers.length >= 4) break;
    }
    const snap = snapshotMusicMix({
      ...share,
      covers,
      img: covers[0] || '',
      coverImg: covers[0] || share.coverImg,
      trackCount: idsOfShare(share).length || (Array.isArray(share.tracks) ? share.tracks.length : 0),
    });
    if (snap) byId.set(String(snap.id), snap);
  }
  return byId;
};

const loadClipMixes = async (tokens) => {
  const shares = await MusicMixShare.find({ token: { $in: tokens } }).lean();
  const ownerIds = [...new Set(shares.map((share) => share.ownerUserId).filter(Boolean))];
  const mixRows = ownerIds.length
    ? await MusicMix.find({
      userId: { $in: ownerIds },
      contentType: 'klip',
    }).select({ userId: 1, genre: 1, contentType: 1, contentId: 1, position: 1 }).sort({ position: 1 }).lean()
    : [];
  const mixByKey = new Map();
  for (const row of mixRows) {
    const key = mixCoverKey(row.userId, row.contentType, row.genre);
    if (!mixByKey.has(key)) mixByKey.set(key, []);
    mixByKey.get(key).push(row);
  }
  const idsOfShare = (share) => {
    const live = mixByKey.get(mixCoverKey(share.ownerUserId, share.contentType, share.genre)) || [];
    const ids = idsFromRows(live.length ? live : share.tracks, share.leadId);
    return ids.length ? ids : clipIdsOf(share);
  };
  const allIds = [];
  const seenIds = new Set();
  for (const share of shares) {
    if (normalizeMixContentType(share?.contentType) !== 'klip') continue;
    for (const id of idsOfShare(share)) {
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      allIds.push(id);
    }
  }
  const clips = allIds.length
    ? await Clip.find({ id: { $in: allIds } }).select('id img').lean()
    : [];
  const imgById = new Map();
  for (const clip of clips) {
    const img = String(clip?.img || '').trim();
    if (img) imgById.set(String(clip.id), img);
  }
  const byId = new Map();
  for (const share of shares) {
    if (normalizeMixContentType(share?.contentType) !== 'klip') continue;
    const covers = [];
    const seenImg = new Set();
    for (const id of idsOfShare(share)) {
      const img = imgById.get(String(id));
      if (!img || seenImg.has(img)) continue;
      seenImg.add(img);
      covers.push(img);
      if (covers.length >= 4) break;
    }
    const snap = snapshotClipMix({
      ...share,
      covers,
      img: covers[0] || '',
      coverImg: covers[0] || share.coverImg,
      trackCount: idsOfShare(share).length || (Array.isArray(share.tracks) ? share.tracks.length : 0),
    });
    if (snap) byId.set(String(snap.id), snap);
  }
  return byId;
};

const hydrateContentShares = async (rows) => {
  const list = Array.isArray(rows) ? rows : [];
  const withMovies = await paintKind(list, 'movie', loadMovies);
  const withTrailers = await paintKind(withMovies, 'trailer', loadTrailers, { tokens: true });
  const withTrillers = await paintKind(withTrailers, 'triller', loadTrillers);
  const withShorts = await paintKind(withTrillers, 'shorts', loadShorts);
  const withPosts = await paintKind(withShorts, 'post', loadPosts);
  const withChannels = await paintKind(withPosts, 'channel', loadChannels, { tokens: true });
  const withClips = await paintKind(withChannels, 'clip', loadClips);
  const withConcerts = await paintKind(withClips, 'concert', loadConcerts);
  const withTracks = await paintKind(withConcerts, 'music', loadTracks);
  const withAlbums = await paintKind(withTracks, 'album', loadAlbums);
  const withMusicMixes = await paintKind(withAlbums, 'musicMix', loadMusicMixes, { tokens: true });
  return paintKind(withMusicMixes, 'clipMix', loadClipMixes, { tokens: true });
};

module.exports = {
  hydrateContentShares,
};
