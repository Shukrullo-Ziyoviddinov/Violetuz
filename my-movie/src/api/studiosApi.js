import { resolveApiBaseUrl } from './apiBase';

const getApiBaseUrl = () => resolveApiBaseUrl();

export const isStudioLike = (item) =>
  item &&
  typeof item === 'object' &&
  typeof item.id === 'string' &&
  item.id.trim() !== '' &&
  item.title != null &&
  (typeof item.title === 'string' || typeof item.title === 'object') &&
  (typeof item.filterStudio === 'string' ||
    (Array.isArray(item.filterStudio) &&
      item.filterStudio.every((value) => typeof value === 'string')));

export const normalizeStudiosPayload = (payload) => {
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.data)
      ? payload.data
      : [];
  return list.filter(isStudioLike);
};

const fetchJson = async (url, signal) => {
  const res = await fetch(url, signal ? { signal } : undefined);
  if (!res.ok) {
    throw new Error(`Studios API error: ${res.status}`);
  }
  return res.json();
};

export const fetchAllStudios = async ({ signal } = {}) => {
  const data = await fetchJson(`${getApiBaseUrl()}/studios`, signal);
  return normalizeStudiosPayload(data);
};

export const fetchStudioById = async (id, signal) => {
  const data = await fetchJson(
    `${getApiBaseUrl()}/studios/${encodeURIComponent(id)}`,
    signal
  );
  return isStudioLike(data?.data) ? data.data : null;
};

export const fetchStudioMoviesWindow = async (
  id,
  { offset = 0, limit = 24, filters, signal } = {}
) => {
  const params = new URLSearchParams({
    offset: String(offset),
    limit: String(limit),
  });
  if (filters?.rating != null && filters.rating !== '') {
    params.set('ratingType', String(filters.ratingType || 'rating'));
    params.set('rating', String(filters.rating));
  }
  if (filters?.country) {
    params.set('country', String(filters.country));
  }
  if (Array.isArray(filters?.genres) && filters.genres.length > 0) {
    params.set('genres', filters.genres.join(','));
  }
  if (filters?.age != null && filters.age !== '') {
    params.set('age', String(filters.age));
  }
  const data = await fetchJson(
    `${getApiBaseUrl()}/studios/${encodeURIComponent(id)}/movies?${params.toString()}`,
    signal
  );
  return data?.data || { items: [], nextOffset: offset, hasMore: false, total: 0 };
};
