import { resolveApiBaseUrl } from './apiBase';

const API_BASE_URL = resolveApiBaseUrl();

export const isArtistLike = (item) =>
  item &&
  typeof item === 'object' &&
  typeof item.id === 'string' &&
  typeof item.name === 'string';

export const normalizeArtistsPayload = (payload) => {
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.data)
      ? payload.data
      : [];
  return list.filter(isArtistLike);
};

const fetchJson = async (url) => {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Artists API error: ${res.status}`);
  }
  return res.json();
};

export const fetchAllArtists = async () => {
  const data = await fetchJson(`${API_BASE_URL}/artists`);
  return normalizeArtistsPayload(data);
};

export const fetchArtistsByIds = async (ids = [], signal) => {
  const clean = [...new Set((ids || []).map((v) => String(v ?? '').trim()).filter(Boolean))];
  if (!clean.length) return [];
  const query = new URLSearchParams({ ids: clean.join(',') });
  const res = await fetch(`${API_BASE_URL}/artists?${query.toString()}`, { signal });
  if (!res.ok) {
    throw new Error(`Artists API error: ${res.status}`);
  }
  const data = await res.json();
  return normalizeArtistsPayload(data);
};

export const fetchPagedArtists = async ({ offset = 0, limit = 24, signal } = {}) => {
  const query = new URLSearchParams({ offset: String(offset), limit: String(limit) });
  const res = await fetch(`${API_BASE_URL}/artists?${query.toString()}`, { signal });
  if (!res.ok) {
    throw new Error(`Artists API error: ${res.status}`);
  }
  const data = await res.json();
  return {
    items: normalizeArtistsPayload(data),
    total: Number(data?.total ?? 0),
    hasMore: Boolean(data?.hasMore),
    nextOffset: Number(data?.nextOffset ?? offset),
  };
};

export const fetchArtistById = async (id, signal) => {
  const res = await fetch(`${API_BASE_URL}/artists/${encodeURIComponent(id)}`, { signal });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Artists API error: ${res.status}`);
  }
  const data = await res.json();
  return isArtistLike(data?.data) ? data.data : null;
};

export const fetchArtistContentSummary = async (artistId, signal) => {
  const res = await fetch(
    `${API_BASE_URL}/artists/${encodeURIComponent(artistId)}/content?kind=summary`,
    { signal }
  );
  if (!res.ok) {
    throw new Error(`Artist summary API error: ${res.status}`);
  }
  const json = await res.json();
  return json?.data || {};
};

export const fetchArtistContentWindow = async ({
  artistId,
  kind,
  offset = 0,
  limit = 24,
  signal,
} = {}) => {
  const query = new URLSearchParams({
    kind: String(kind || 'music'),
    offset: String(offset),
    limit: String(limit),
  });
  const res = await fetch(
    `${API_BASE_URL}/artists/${encodeURIComponent(artistId)}/content?${query}`,
    { signal }
  );
  if (!res.ok) {
    const error = new Error(`Artist content API error: ${res.status}`);
    error.status = res.status;
    throw error;
  }
  const json = await res.json();
  const page = json?.data;
  if (!Array.isArray(page?.items) || !Number.isSafeInteger(page.nextOffset)) {
    throw new Error('Invalid artist content window response');
  }
  return page;
};
