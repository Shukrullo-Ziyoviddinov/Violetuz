import { resolveApiBaseUrl } from './apiBase';

const API_BASE_URL = resolveApiBaseUrl();

export const isAlbumLike = (item) =>
  item &&
  typeof item === 'object' &&
  item.id != null &&
  typeof item.title === 'string' &&
  typeof item.categoryNameMusic === 'string' &&
  Array.isArray(item.songs);

export const normalizeAlbumsPayload = (payload) => {
  if (Array.isArray(payload)) {
    return payload.filter(isAlbumLike);
  }

  if (Array.isArray(payload?.data)) {
    return payload.data.filter(isAlbumLike);
  }

  return [];
};

const fetchJson = async (url, signal) => {
  const res = await fetch(url, signal ? { signal } : undefined);
  if (!res.ok) {
    const error = new Error(`Albums API error: ${res.status}`);
    error.status = res.status;
    throw error;
  }
  return res.json();
};

export const fetchAllAlbums = async () => {
  const data = await fetchJson(`${API_BASE_URL}/albums`);
  return normalizeAlbumsPayload(data);
};

export const fetchAlbumsByIds = async (ids = [], { view = 'home', signal } = {}) => {
  const clean = [...new Set((ids || []).map((v) => Number(v)).filter((n) => Number.isSafeInteger(n) && n > 0))];
  if (!clean.length) return [];
  const query = new URLSearchParams({ ids: clean.join(',') });
  if (view) query.set('view', view);
  const data = await fetchJson(`${API_BASE_URL}/albums?${query.toString()}`, signal);
  return normalizeAlbumsPayload(data);
};

export const fetchPagedAlbums = async ({ offset = 0, limit = 24, categoryNameMusic, artistId, view = 'home', signal } = {}) => {
  const query = new URLSearchParams({ offset: String(offset), limit: String(limit) });
  if (categoryNameMusic) query.set('categoryNameMusic', categoryNameMusic);
  if (artistId) query.set('artistId', artistId);
  if (view) query.set('view', view);
  const data = await fetchJson(`${API_BASE_URL}/albums?${query.toString()}`, signal);
  return {
    items: normalizeAlbumsPayload(data),
    total: Number(data?.total ?? 0),
    hasMore: Boolean(data?.hasMore),
    nextOffset: Number(data?.nextOffset ?? offset),
  };
};

export const fetchAlbumsByCategory = async (categoryNameMusic) => {
  const query = new URLSearchParams({ categoryNameMusic });
  const data = await fetchJson(`${API_BASE_URL}/albums?${query.toString()}`);
  return normalizeAlbumsPayload(data);
};

export const fetchAlbumsByArtist = async (artistId) => {
  const data = await fetchJson(`${API_BASE_URL}/albums/artist/${encodeURIComponent(artistId)}`);
  return normalizeAlbumsPayload(data);
};

export const fetchAlbumById = async (id, signal) => {
  const data = await fetchJson(`${API_BASE_URL}/albums/${id}`, signal);
  return isAlbumLike(data?.data) ? data.data : null;
};
