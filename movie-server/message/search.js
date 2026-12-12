'use strict';

const User = require('../models/User.model');
const Channel = require('../models/Channel.model');
const Actor = require('../models/Actor.model');
const Artist = require('../models/Artist.model');
const Group = require('../groups/models/Group.model');
const {
  MIN_QUERY,
  escapeRegex,
  normalizeText,
  normalizeHandle,
  textScore,
  handleScore,
  pickLangName,
} = require('./searchRank');

const { otherIdsFor } = require('./block');

const PER_KIND = 12;
const MAX_ITEMS = 24;

const USER_FIELDS = 'name username usernameNormalized avatar';
const CHANNEL_FIELDS = 'id name username usernameNormalized avatar';
const ACTOR_FIELDS = 'id name image';
const ARTIST_FIELDS = 'id name img imgArtist';
const GROUP_FIELDS = 'name username usernameNormalized avatar visibility';

const toUserCard = (row, score) => ({
  kind: 'user',
  id: String(row._id),
  name: String(row.name || '').trim(),
  username: String(row.username || '').trim(),
  avatar: String(row.avatar || '').trim(),
  score,
});

const toChannelCard = (row, score) => ({
  kind: 'channel',
  id: String(row.id || row._id || ''),
  name: String(row.name || '').trim(),
  username: String(row.username || '').trim(),
  avatar: String(row.avatar || '').trim(),
  score,
});

const toActorCard = (row, lang, score) => ({
  kind: 'actor',
  id: String(row.id ?? row._id ?? ''),
  name: pickLangName(row.name, lang),
  username: '',
  avatar: String(row.image || '').trim(),
  score,
});

const toArtistCard = (row, score) => ({
  kind: 'artist',
  id: String(row.id || row._id || ''),
  name: String(row.name || '').trim(),
  username: '',
  avatar: String(row.imgArtist || row.img || '').trim(),
  score,
});

const toGroupCard = (row, score) => ({
  kind: 'group',
  id: String(row._id || ''),
  name: String(row.name || '').trim(),
  username: String(row.username || '').trim(),
  avatar: String(row.avatar || '').trim(),
  score,
});

const handleFilter = (raw) => {
  const handle = normalizeHandle(raw);
  if (handle.length < MIN_QUERY) return null;
  const hx = new RegExp(`^${escapeRegex(handle)}`, 'i');
  return { $or: [{ usernameNormalized: hx }, { username: hx }] };
};

const titleFilter = (raw) => {
  const text = normalizeText(raw);
  if (text.length < MIN_QUERY) return null;
  const rx = new RegExp(`^${escapeRegex(text)}`, 'i');
  return { $or: [{ name: rx }, { 'name.uz': rx }, { 'name.ru': rx }] };
};

const rankRows = (rows, query, toCard, byHandle) => {
  const scored = [];
  for (const row of rows) {
    const card = toCard(row);
    if (!card.id || !card.name) continue;
    const score = byHandle
      ? handleScore(query, card.username)
      : textScore(query, card.name);
    if (score <= 0) continue;
    scored.push({ ...card, score });
  }
  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return scored.slice(0, PER_KIND);
};

const rankGroups = (rows, query) => {
  const scored = [];
  for (const row of rows) {
    const card = toGroupCard(row, 0);
    if (!card.id || !card.name) continue;
    const score = Math.max(handleScore(query, card.username), textScore(query, card.name));
    if (score <= 0) continue;
    scored.push({ ...card, score });
  }
  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return scored.slice(0, PER_KIND);
};

const publicGroupFilter = (byHandle, byTitle) => {
  const parts = [];
  if (byHandle) parts.push(byHandle);
  if (byTitle) parts.push(byTitle);
  if (!parts.length) return null;
  return parts.length === 1
    ? { visibility: 'public', ...parts[0] }
    : { visibility: 'public', $or: parts };
};

const searchMessagePeople = async (rawQuery, { lang = 'uz', excludeUserId = '' } = {}) => {
  const query = String(rawQuery || '').trim();
  const byHandle = handleFilter(query);
  const byTitle = titleFilter(query);
  if (!byHandle && !byTitle) return { items: [] };

  const blockedIds = excludeUserId ? await otherIdsFor(excludeUserId) : [];
  const skipIds = [
    ...(excludeUserId ? [excludeUserId] : []),
    ...blockedIds,
  ].filter(Boolean);
  const userQuery = byHandle
    ? (skipIds.length ? { $and: [byHandle, { _id: { $nin: skipIds } }] } : byHandle)
    : null;
  const empty = [];
  const groupQuery = publicGroupFilter(byHandle, byTitle);

  const [users, channels, actors, artists, groups] = await Promise.all([
    userQuery ? User.find(userQuery).select(USER_FIELDS).limit(40).lean() : empty,
    byHandle ? Channel.find(byHandle).select(CHANNEL_FIELDS).limit(40).lean() : empty,
    byTitle ? Actor.find(byTitle).select(ACTOR_FIELDS).limit(40).lean() : empty,
    byTitle ? Artist.find(byTitle).select(ARTIST_FIELDS).limit(40).lean() : empty,
    groupQuery ? Group.find(groupQuery).select(GROUP_FIELDS).limit(40).lean() : empty,
  ]);

  const items = [
    ...rankRows(users, query, (row) => toUserCard(row, 0), true),
    ...rankRows(channels, query, (row) => toChannelCard(row, 0), true),
    ...rankRows(actors, query, (row) => toActorCard(row, lang, 0), false),
    ...rankRows(artists, query, (row) => toArtistCard(row, 0), false),
    ...rankGroups(groups, query),
  ]
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, MAX_ITEMS)
    .map(({ score, ...item }) => item);

  return { items };
};

module.exports = {
  searchMessagePeople,
};
