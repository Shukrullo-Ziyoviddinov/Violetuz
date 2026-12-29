import { resolveApiBaseUrl } from './apiBase';

const API_BASE_URL = resolveApiBaseUrl();

export const isConcertLike = (item) =>
  item &&
  typeof item === 'object' &&
  item.id != null &&
  typeof item.title === 'string' &&
  typeof item.categoryNameMusic === 'string' &&
  typeof item.video === 'string';

export const normalizeConcertsPayload = (payload) => {
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.data)
      ? payload.data
      : [];
  return list.filter(isConcertLike);
};

export const isConcertSectionLike = (item) =>
  item &&
  typeof item === 'object' &&
  typeof item.id === 'string' &&
  typeof item.categoryNameMusic === 'string';

export const normalizeConcertSectionsPayload = (payload) => {
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.data)
      ? payload.data
      : [];
  return list.filter(isConcertSectionLike);
};

const fetchJson = async (url, signal) => {
  const res = await fetch(url, { credentials: 'include', ...(signal ? { signal } : {}) });
  if (!res.ok) {
    const error = new Error(`Concerts API error: ${res.status}`);
    error.status = res.status;
    throw error;
  }
  return res.json();
};

export const fetchAllConcerts = async () => {
  const data = await fetchJson(`${API_BASE_URL}/concerts`);
  return normalizeConcertsPayload(data);
};

export const fetchConcertsByIds = async (ids = [], { view = 'home', signal } = {}) => {
  const clean = [...new Set((ids || []).map((v) => Number(v)).filter((n) => Number.isSafeInteger(n) && n > 0))];
  if (!clean.length) return [];
  const query = new URLSearchParams({ ids: clean.join(',') });
  if (view) query.set('view', view);
  const data = await fetchJson(`${API_BASE_URL}/concerts?${query.toString()}`, signal);
  return normalizeConcertsPayload(data);
};

export const fetchPagedConcerts = async ({ offset = 0, limit = 24, categoryNameMusic, artistId, view = 'home', signal } = {}) => {
  const query = new URLSearchParams({ offset: String(offset), limit: String(limit) });
  if (categoryNameMusic) query.set('categoryNameMusic', categoryNameMusic);
  if (artistId) query.set('artistId', artistId);
  if (view) query.set('view', view);
  const data = await fetchJson(`${API_BASE_URL}/concerts?${query.toString()}`, signal);
  return {
    items: normalizeConcertsPayload(data),
    total: Number(data?.total ?? 0),
    hasMore: Boolean(data?.hasMore),
    nextOffset: Number(data?.nextOffset ?? offset),
  };
};

export const fetchConcertsByCategory = async (categoryNameMusic) => {
  const query = new URLSearchParams({ categoryNameMusic });
  const data = await fetchJson(`${API_BASE_URL}/concerts?${query.toString()}`);
  return normalizeConcertsPayload(data);
};

export const fetchConcertsByArtist = async (artistId) => {
  const data = await fetchJson(`${API_BASE_URL}/concerts/artist/${encodeURIComponent(artistId)}`);
  return normalizeConcertsPayload(data);
};

export const fetchConcertById = async (id, signal) => {
  const data = await fetchJson(`${API_BASE_URL}/concerts/${id}`, signal);
  return isConcertLike(data?.data) ? data.data : null;
};

export const fetchConcertSections = async () => {
  const data = await fetchJson(`${API_BASE_URL}/concert-sections`);
  return normalizeConcertSectionsPayload(data);
};
