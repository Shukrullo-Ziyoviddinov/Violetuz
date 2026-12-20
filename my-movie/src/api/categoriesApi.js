import { resolveApiBaseUrl } from './apiBase';

const getApiBaseUrl = () => resolveApiBaseUrl();

export const isCategoryLike = (item) =>
  item &&
  typeof item === 'object' &&
  typeof item.id === 'string' &&
  item.id.trim() !== '' &&
  item.title != null &&
  (typeof item.title === 'string' || typeof item.title === 'object') &&
  (item.filterCategory == null ||
    typeof item.filterCategory === 'string' ||
    (Array.isArray(item.filterCategory) &&
      item.filterCategory.every((value) => typeof value === 'string')));

export const normalizeCategoriesPayload = (payload) => {
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.data)
      ? payload.data
      : [];
  return list.filter(isCategoryLike);
};

const fetchJson = async (url, signal) => {
  const res = await fetch(url, signal ? { signal } : undefined);
  if (!res.ok) {
    throw new Error(`Categories API error: ${res.status}`);
  }
  return res.json();
};

export const fetchAllCategories = async ({ signal } = {}) => {
  const data = await fetchJson(`${getApiBaseUrl()}/categories`, signal);
  return normalizeCategoriesPayload(data);
};

export const fetchCategoryById = async (id) => {
  const data = await fetchJson(
    `${getApiBaseUrl()}/categories/${encodeURIComponent(id)}`
  );
  return isCategoryLike(data?.data) ? data.data : null;
};
