import { resolveApiBaseUrl } from './apiBase';

const API_BASE_URL = resolveApiBaseUrl();

export const isClipLike = (item) =>
  item &&
  typeof item === 'object' &&
  item.id != null &&
  typeof item.title === 'string' &&
  typeof item.categoryNameMusic === 'string' &&
  typeof item.video === 'string';

export const normalizeClipsPayload = (payload) => {
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.data)
      ? payload.data
      : [];
  return list.filter(isClipLike);
};

export const isClipSectionLike = (item) =>
  item &&
  typeof item === 'object' &&
  typeof item.id === 'string' &&
  typeof item.categoryNameMusic === 'string';

export const normalizeClipSectionsPayload = (payload) => {
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.data)
      ? payload.data
      : [];
  return list.filter(isClipSectionLike);
};

const fetchJson = async (url, signal) => {
  const res = await fetch(url, { credentials: 'include', ...(signal ? { signal } : {}) });
  if (!res.ok) {
    const error = new Error(`Clips API error: ${res.status}`);
    error.status = res.status;
    throw error;
  }
  return res.json();
};

export const fetchAllClips = async () => {
  const data = await fetchJson(`${API_BASE_URL}/clips`);
  return normalizeClipsPayload(data);
};

export const fetchClipsByIds = async (ids = [], { view = 'home', signal } = {}) => {
  const clean = [...new Set((ids || []).map((v) => Number(v)).filter((n) => Number.isSafeInteger(n) && n > 0))];
  if (!clean.length) return [];
  const query = new URLSearchParams({ ids: clean.join(',') });
  if (view) query.set('view', view);
  const data = await fetchJson(`${API_BASE_URL}/clips?${query.toString()}`, signal);
  return normalizeClipsPayload(data);
};

export const fetchPagedClips = async ({ offset = 0, limit = 24, categoryNameMusic, artistId, view = 'home', signal } = {}) => {
  const query = new URLSearchParams({ offset: String(offset), limit: String(limit) });
  if (categoryNameMusic) query.set('categoryNameMusic', categoryNameMusic);
  if (artistId) query.set('artistId', artistId);
  if (view) query.set('view', view);
  const data = await fetchJson(`${API_BASE_URL}/clips?${query.toString()}`, signal);
  return {
    items: normalizeClipsPayload(data),
    total: Number(data?.total ?? 0),
    hasMore: Boolean(data?.hasMore),
    nextOffset: Number(data?.nextOffset ?? offset),
  };
};

export const fetchClipsByCategory = async (categoryNameMusic) => {
  const query = new URLSearchParams({ categoryNameMusic });
  const data = await fetchJson(`${API_BASE_URL}/clips?${query.toString()}`);
  return normalizeClipsPayload(data);
};

export const fetchClipsByArtist = async (artistId) => {
  const data = await fetchJson(`${API_BASE_URL}/clips/artist/${encodeURIComponent(artistId)}`);
  return normalizeClipsPayload(data);
};

export const fetchClipById = async (id, signal) => {
  const data = await fetchJson(`${API_BASE_URL}/clips/${id}`, signal);
  return isClipLike(data?.data) ? data.data : null;
};

export const fetchClipSections = async () => {
  const data = await fetchJson(`${API_BASE_URL}/clip-sections`);
  return normalizeClipSectionsPayload(data);
};
