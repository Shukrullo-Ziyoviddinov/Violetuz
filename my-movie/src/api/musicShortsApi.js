import { resolveApiBaseUrl } from './apiBase';

const API_BASE_URL = resolveApiBaseUrl();

export const isMusicShortLike = (item) =>
  item &&
  typeof item === 'object' &&
  item.id != null &&
  item.musicId != null &&
  (item.contentType === 'music' || item.contentType === 'klip' || item.contentType === 'konsert') &&
  item.video &&
  typeof item.video === 'object';

export const normalizeMusicShortsPayload = (payload) => {
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.data)
      ? payload.data
      : [];
  return list.filter(isMusicShortLike);
};

const fetchJson = async (url, signal) => {
  const res = await fetch(url, { credentials: 'include', signal });
  if (!res.ok) {
    throw new Error(`Music shorts API error: ${res.status}`);
  }
  return res.json();
};

export const fetchAllMusicShorts = async ({ signal } = {}) => {
  const data = await fetchJson(`${API_BASE_URL}/music-shorts`, signal);
  return normalizeMusicShortsPayload(data);
};

export const fetchMusicShortsByIds = async (ids, signal) => {
  const query = new URLSearchParams({ ids: ids.join(','), view: 'home' });
  const wanted = new Set(ids.map(String));
  return normalizeMusicShortsPayload(
    await fetchJson(`${API_BASE_URL}/music-shorts?${query}`, signal)
  ).filter((short) => wanted.has(String(short.id)));
};

export const fetchMusicShortsByArtist = async (artistId) => {
  const data = await fetchJson(
    `${API_BASE_URL}/music-shorts/artist/${encodeURIComponent(artistId)}`
  );
  return normalizeMusicShortsPayload(data);
};

export const fetchMusicShortById = async (id) => {
  const data = await fetchJson(`${API_BASE_URL}/music-shorts/${id}`);
  return isMusicShortLike(data?.data) ? data.data : null;
};
