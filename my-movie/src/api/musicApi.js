import { resolveApiBaseUrl } from './apiBase';
import {
  isMusicLike,
  normalizeMusicPayload,
  normalizeMusicSectionsPayload,
  normalizeMusicPageContentPayload,
} from './musicValidation';

const API_BASE_URL = resolveApiBaseUrl();

const fetchJson = async (url, signal) => {
  const res = await fetch(url, { credentials: 'include', ...(signal ? { signal } : {}) });
  if (!res.ok) {
    const error = new Error(`Music API error: ${res.status}`);
    error.status = res.status;
    throw error;
  }
  return res.json();
};

export const fetchAllMusic = async () => {
  const data = await fetchJson(`${API_BASE_URL}/music`);
  return normalizeMusicPayload(data);
};

export const fetchMusicByIds = async (ids = [], { view = 'home', signal } = {}) => {
  const clean = [...new Set((ids || []).map((v) => Number(v)).filter((n) => Number.isSafeInteger(n) && n > 0))];
  if (!clean.length) return [];
  const query = new URLSearchParams({ ids: clean.join(',') });
  if (view) query.set('view', view);
  const data = await fetchJson(`${API_BASE_URL}/music?${query.toString()}`, signal);
  return normalizeMusicPayload(data);
};

export const fetchPagedMusic = async ({ offset = 0, limit = 24, categoryNameMusic, artistId, view = 'home', signal } = {}) => {
  const query = new URLSearchParams({ offset: String(offset), limit: String(limit) });
  if (categoryNameMusic) query.set('categoryNameMusic', categoryNameMusic);
  if (artistId) query.set('artistId', artistId);
  if (view) query.set('view', view);
  const data = await fetchJson(`${API_BASE_URL}/music?${query.toString()}`, signal);
  return {
    items: normalizeMusicPayload(data),
    total: Number(data?.total ?? 0),
    hasMore: Boolean(data?.hasMore),
    nextOffset: Number(data?.nextOffset ?? offset),
  };
};

export const fetchMusicByCategory = async (categoryNameMusic) => {
  const query = new URLSearchParams({ categoryNameMusic });
  const data = await fetchJson(`${API_BASE_URL}/music?${query.toString()}`);
  return normalizeMusicPayload(data);
};

export const fetchMusicByArtist = async (artistId) => {
  const data = await fetchJson(`${API_BASE_URL}/music/artist/${encodeURIComponent(artistId)}`);
  return normalizeMusicPayload(data);
};

export const fetchMusicById = async (id, signal) => {
  const data = await fetchJson(`${API_BASE_URL}/music/${id}`, signal);
  return isMusicLike(data?.data) ? data.data : null;
};

export const fetchRecentlyUploadedMusic = async ({ hydrate = false, signal } = {}) => {
  const query = hydrate ? '?hydrate=1' : '';
  const data = await fetchJson(`${API_BASE_URL}/music/recently-uploaded${query}`, signal);
  const items = Array.isArray(data?.items) ? data.items : [];
  return {
    items,
    artists: Array.isArray(data?.artists) ? data.artists : [],
    limit: Number(data?.limit) || 20,
    count: items.length,
  };
};

export const fetchPagedRecentlyUploadedMusic = async ({
  offset = 0,
  limit = 10,
  version,
  signal,
} = {}) => {
  const safeOffset = Math.max(0, Number(offset) || 0);
  const safeLimit = Math.min(40, Math.max(1, Number(limit) || 10));
  const query = new URLSearchParams({
    offset: String(safeOffset),
    limit: String(safeLimit),
  });
  if (version) query.set('version', String(version));
  const data = await fetchJson(`${API_BASE_URL}/music/recently-uploaded?${query.toString()}`, signal);
  const items = Array.isArray(data?.items) ? data.items : [];
  return {
    items,
    artists: Array.isArray(data?.artists) ? data.artists : [],
    hasMore: Boolean(data?.hasMore),
    nextOffset: Number.isFinite(Number(data?.nextOffset))
      ? Math.max(0, Number(data.nextOffset))
      : safeOffset + items.length,
    total: Number.isFinite(Number(data?.total)) ? Number(data.total) : items.length,
    version: data?.version || null,
  };
};

export const fetchMusicSections = async () => {
  const data = await fetchJson(`${API_BASE_URL}/music-sections`);
  return normalizeMusicSectionsPayload(data);
};

export const fetchMusicPageContent = async () => {
  const data = await fetchJson(`${API_BASE_URL}/music-sections/page-content`);
  return normalizeMusicPageContentPayload(data);
};
