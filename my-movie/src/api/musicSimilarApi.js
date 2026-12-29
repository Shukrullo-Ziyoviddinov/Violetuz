/**
 * Music / klip / albom "Shunga o'xshash" — GET /music/:id/similar (cache).
 * recommendation-music / movie-similar API lariga ulanmaydi.
 */
import { resolveApiBaseUrl } from './apiBase';

const API_BASE_URL = resolveApiBaseUrl();

/**
 * @param {string|number} id
 * @param {{ type?: 'music'|'klip'|'album', limit?: number }} [options]
 * @returns {Promise<object[]>}
 */
export const fetchSimilarMusicItems = async (id, options = {}) => {
  const sourceId = id == null ? '' : String(id).trim();
  if (!sourceId) return [];

  const params = new URLSearchParams();
  const type = String(options.type || 'music')
    .trim()
    .toLowerCase();
  if (type) params.set('type', type);

  const limit = Number(options.limit);
  if (Number.isFinite(limit) && limit > 0) {
    params.set('limit', String(Math.floor(limit)));
  }

  const query = params.toString();
  const url = `${API_BASE_URL}/music/${encodeURIComponent(sourceId)}/similar${
    query ? `?${query}` : ''
  }`;

  const response = await fetch(url, { credentials: 'include' });
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok || payload?.success === false) {
    const err = new Error(payload?.message || 'Similar music request failed');
    err.status = response.status;
    throw err;
  }

  const items = payload?.data?.items;
  return Array.isArray(items) ? items : [];
};

export const fetchPagedSimilarMusicItems = async (
  id,
  { type = 'music', offset = 0, limit, totalLimit, version, signal } = {}
) => {
  const sourceId = id == null ? '' : String(id).trim();
  if (!sourceId) {
    return { items: [], hasMore: false, nextOffset: 0, version: null };
  }

  const params = new URLSearchParams();
  const normalizedType = String(type || 'music').trim().toLowerCase();
  if (normalizedType) params.set('type', normalizedType);
  params.set('offset', String(Math.max(0, Number(offset) || 0)));
  if (limit != null) params.set('limit', String(Math.max(1, Number(limit) || 1)));
  if (totalLimit != null) params.set('totalLimit', String(Math.max(1, Number(totalLimit) || 1)));
  if (version) params.set('version', String(version));

  const url = `${API_BASE_URL}/music/${encodeURIComponent(sourceId)}/similar?${params.toString()}`;
  const response = await fetch(url, { credentials: 'include', signal });
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok || payload?.success === false) {
    const err = new Error(payload?.message || 'Similar music request failed');
    err.status = response.status;
    throw err;
  }

  const data = payload?.data || {};
  return {
    items: Array.isArray(data.items) ? data.items : [],
    artists: Array.isArray(data.artists) ? data.artists : [],
    hasMore: Boolean(data.hasMore),
    nextOffset: Number(data.nextOffset) || 0,
    total: Number.isFinite(Number(data.total)) ? Number(data.total) : null,
    version: data.version || null,
  };
};
