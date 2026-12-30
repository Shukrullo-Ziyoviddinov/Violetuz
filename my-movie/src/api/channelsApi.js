import { resolveApiBaseUrl } from './apiBase';

const API_BASE_URL = resolveApiBaseUrl();

export const isChannelLike = (item) =>
  item &&
  typeof item === 'object' &&
  typeof item.id === 'string' &&
  typeof item.name === 'string';

export const normalizeChannelsPayload = (payload) => {
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.data)
      ? payload.data
      : [];
  return list.filter(isChannelLike);
};

const fetchJson = async (url) => {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Channels API error: ${res.status}`);
  }
  return res.json();
};

export const fetchAllChannels = async () => {
  const data = await fetchJson(`${API_BASE_URL}/channels`);
  return normalizeChannelsPayload(data);
};

export const fetchChannelById = async (id) => {
  const res = await fetch(`${API_BASE_URL}/channels/${encodeURIComponent(id)}`);
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Channels API error: ${res.status}`);
  }
  const data = await res.json();
  return isChannelLike(data?.data) ? data.data : null;
};

export const fetchChannelContentWindow = async ({
  channelId,
  kind,
  offset = 0,
  limit = 24,
  signal,
} = {}) => {
  const query = new URLSearchParams({
    kind: String(kind || 'movies'),
    offset: String(offset),
    limit: String(limit),
  });
  const res = await fetch(
    `${API_BASE_URL}/channels/${encodeURIComponent(channelId)}/content?${query}`,
    { signal }
  );
  if (!res.ok) {
    const error = new Error(`Channel content API error: ${res.status}`);
    error.status = res.status;
    throw error;
  }
  const json = await res.json();
  const page = json?.data;
  if (!Array.isArray(page?.items) || !Number.isSafeInteger(page.nextOffset)) {
    throw new Error('Invalid channel content window response');
  }
  return page;
};

export const fetchChannelFilterCatalog = async (channelId, { signal } = {}) => {
  const id = String(channelId || '').trim();
  if (!id) {
    return { movie: [], music: [], klip: [], album: [], konsert: [] };
  }
  const res = await fetch(
    `${API_BASE_URL}/channels/${encodeURIComponent(id)}/filter-catalog`,
    { signal }
  );
  if (!res.ok) {
    const error = new Error(`Channel filter catalog API error: ${res.status}`);
    error.status = res.status;
    throw error;
  }
  const json = await res.json();
  const data = json?.data || {};
  return {
    movie: Array.isArray(data.movie) ? data.movie : [],
    music: Array.isArray(data.music) ? data.music : [],
    klip: Array.isArray(data.klip) ? data.klip : [],
    album: Array.isArray(data.album) ? data.album : [],
    konsert: Array.isArray(data.konsert) ? data.konsert : [],
  };
};
