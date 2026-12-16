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

const fetchJson = async (url) => {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Studios API error: ${res.status}`);
  }
  return res.json();
};

export const fetchAllStudios = async () => {
  const data = await fetchJson(`${getApiBaseUrl()}/studios`);
  return normalizeStudiosPayload(data);
};

export const fetchStudioById = async (id) => {
  const data = await fetchJson(
    `${getApiBaseUrl()}/studios/${encodeURIComponent(id)}`
  );
  return isStudioLike(data?.data) ? data.data : null;
};
