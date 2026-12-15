const Movie = require('../../models/Movie.model');
const Music = require('../../models/Music.model');
const Clip = require('../../models/Clip.model');
const Concert = require('../../models/Concert.model');
const ShortVideo = require('../../models/ShortVideo.model');
const MusicShort = require('../../models/MusicShort.model');
const Actor = require('../../models/Actor.model');
const Artist = require('../../models/Artist.model');
const Channel = require('../../models/Channel.model');
const Post = require('../../posts/Post.model');
const { FEED_PER_TYPE_LIMIT } = require('../../constants/feed.constants');

const actorIdMatchers = (rawId) => {
  const str = String(rawId).trim();
  const num = Number(str);
  if (Number.isInteger(num) && String(num) === str) {
    return [num, str];
  }
  return [str];
};

const pickLocalized = (value) => {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  return String(value.uz || value.ru || '').trim();
};

const sortAt = (doc) => {
  const oid = doc?._id;
  if (oid && typeof oid.getTimestamp === 'function') {
    return oid.getTimestamp().getTime();
  }
  return 0;
};

const latestByAutoId = (Model, filter, fields) =>
  Model.find(filter)
    .select(fields)
    .sort({ id: -1 })
    .limit(FEED_PER_TYPE_LIMIT)
    .lean();

const loadActorsByIds = async (ids) => {
  const nums = ids
    .map((id) => Number(id))
    .filter((n) => Number.isInteger(n));
  if (!nums.length) return new Map();
  const rows = await Actor.find({ id: { $in: nums } })
    .select('id name image')
    .lean();
  return new Map(rows.map((a) => [String(a.id), a]));
};

const loadChannelsByIds = async (ids) => {
  const strs = ids.map((id) => String(id).trim()).filter(Boolean);
  if (!strs.length) return new Map();
  const rows = await Channel.find({ id: { $in: strs } })
    .select('id name avatar')
    .lean();
  return new Map(rows.map((channel) => [String(channel.id), channel]));
};

const loadArtistsByIds = async (ids) => {
  const strs = ids.map((id) => String(id).trim()).filter(Boolean);
  if (!strs.length) return new Map();
  const rows = await Artist.find({ id: { $in: strs } })
    .select('id name img imgArtist')
    .lean();
  return new Map(rows.map((a) => [String(a.id), a]));
};

const fetchMoviesForChannel = (channelId) => {
  const id = String(channelId || '').trim();
  if (!id) return Promise.resolve([]);
  return latestByAutoId(
    Movie,
    { channelId: id },
    'id title homeImg like dislike specs filterCountry createdAt'
  );
};

const fetchMoviesForActor = (actorId) =>
  latestByAutoId(
    Movie,
    { actors: { $in: actorIdMatchers(actorId) } },
    'id title homeImg like dislike specs filterCountry createdAt'
  );

const fetchMovieShortsForActor = async (actorId) => {
  const movies = await Movie.find({ actors: { $in: actorIdMatchers(actorId) } })
    .select('id')
    .sort({ id: -1 })
    .limit(40)
    .lean();
  const movieIds = movies.map((m) => m.id).filter((id) => id != null);
  if (!movieIds.length) return [];
  return latestByAutoId(
    ShortVideo,
    { movieId: { $in: movieIds } },
    'id movieId video description channelId'
  );
};

const fetchMovieShortsForChannel = (channelId) => {
  const id = String(channelId || '').trim();
  if (!id) return Promise.resolve([]);
  return latestByAutoId(
    ShortVideo,
    { channelId: id },
    'id movieId video description channelId'
  );
};

const fetchMusicForArtist = (artistId) =>
  latestByAutoId(Music, { artistId: String(artistId) }, 'id title img audio artistId channelId');

const fetchClipsForArtist = (artistId) =>
  latestByAutoId(
    Clip,
    { artistId: String(artistId) },
    'id title img like dislike artistId type channelId createdAt'
  );

const fetchConcertsForArtist = (artistId) =>
  latestByAutoId(
    Concert,
    { artistId: String(artistId) },
    'id title img like dislike artistId type channelId createdAt'
  );

const fetchMusicShortsForArtist = (artistId) =>
  latestByAutoId(
    MusicShort,
    { artistId: String(artistId) },
    'id video description artistId musicId channelId type'
  );

const fetchMusicShortsForChannel = (channelId) => {
  const id = String(channelId || '').trim();
  if (!id) return Promise.resolve([]);
  return latestByAutoId(
    MusicShort,
    { channelId: id },
    'id video description artistId musicId channelId type'
  );
};

const fetchPostsForChannel = (channelId) => {
  const id = String(channelId || '').trim();
  if (!id) return Promise.resolve([]);
  return latestByAutoId(
    Post,
    { channelId: id },
    'id channelId text media likes dislikes commentsCount views createdAt'
  );
};

module.exports = {
  pickLocalized,
  sortAt,
  loadActorsByIds,
  loadChannelsByIds,
  loadArtistsByIds,
  fetchMoviesForChannel,
  fetchMoviesForActor,
  fetchMovieShortsForActor,
  fetchMusicForArtist,
  fetchClipsForArtist,
  fetchConcertsForArtist,
  fetchMusicShortsForArtist,
  fetchMovieShortsForChannel,
  fetchMusicShortsForChannel,
  fetchPostsForChannel,
};
