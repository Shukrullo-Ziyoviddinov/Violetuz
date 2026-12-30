/**
 * "Sizga mos musiqalar" lentasi.
 * GET /api/music-home-feed — cookie.
 * POST /api/music-home-feed/guest — localHistory, bazaga yozilmaydi.
 */
import { resolveApiBaseUrl } from './apiBase';
import { getListenHistory } from '../utils/localStorage/guestHistory/musicGuestHistory';

const API_BASE_URL = resolveApiBaseUrl();

const musicHomeFeedFetch = (path, options = {}) =>
  fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

const parseJson = async (response) => {
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok || body?.success === false) {
    const err = new Error(body?.message || 'Music home feed request failed');
    err.status = response.status;
    throw err;
  }
  return body?.data ?? body;
};

export const fetchLoginMusicHomeFeed = async () => {
  const res = await musicHomeFeedFetch('/music-home-feed');
  const data = await parseJson(res);
  return {
    tracks: Array.isArray(data?.tracks) ? data.tracks : [],
    source: data?.source || 'computed',
  };
};

export const fetchGuestMusicHomeFeed = async (localHistory = []) => {
  const res = await musicHomeFeedFetch('/music-home-feed/guest', {
    method: 'POST',
    body: JSON.stringify({
      localHistory: Array.isArray(localHistory) ? localHistory : [],
    }),
  });
  const data = await parseJson(res);
  return {
    tracks: Array.isArray(data?.tracks) ? data.tracks : [],
    source: data?.source || 'guest',
  };
};

const channelPath = (channelId) => {
  const id = String(channelId || '').trim();
  return `/music-home-feed/channel/${encodeURIComponent(id)}`;
};

export const fetchChannelLoginMusicHomeFeed = async (channelId, { hydrate = false } = {}) => {
  const suffix = hydrate ? '?hydrate=1' : '';
  const res = await musicHomeFeedFetch(`${channelPath(channelId)}${suffix}`);
  const data = await parseJson(res);
  return {
    tracks: Array.isArray(data?.tracks) ? data.tracks : [],
    items: Array.isArray(data?.items) ? data.items : [],
    artists: Array.isArray(data?.artists) ? data.artists : [],
    source: data?.source || 'channel',
  };
};

export const fetchChannelGuestMusicHomeFeed = async (
  channelId,
  localHistory = [],
  { hydrate = false } = {}
) => {
  const res = await musicHomeFeedFetch(`${channelPath(channelId)}/guest`, {
    method: 'POST',
    body: JSON.stringify({
      localHistory: Array.isArray(localHistory) ? localHistory : [],
      ...(hydrate ? { hydrate: true } : {}),
    }),
  });
  const data = await parseJson(res);
  return {
    tracks: Array.isArray(data?.tracks) ? data.tracks : [],
    items: Array.isArray(data?.items) ? data.items : [],
    artists: Array.isArray(data?.artists) ? data.artists : [],
    source: data?.source || 'channel_guest',
  };
};

export const fetchChannelViewerMusicHomeFeed = async ({
  channelId,
  isLoggedIn,
  localHistory,
  hydrate = false,
} = {}) => {
  if (isLoggedIn) return fetchChannelLoginMusicHomeFeed(channelId, { hydrate });
  const history = localHistory != null ? localHistory : getListenHistory();
  return fetchChannelGuestMusicHomeFeed(channelId, history, { hydrate });
};

export const fetchViewerMusicHomeFeed = async ({ isLoggedIn, localHistory } = {}) => {
  if (isLoggedIn) return fetchLoginMusicHomeFeed();
  const history = localHistory != null ? localHistory : getListenHistory();
  return fetchGuestMusicHomeFeed(history);
};

const toPageQuery = ({ offset = 0, limit, version } = {}) => {
  const params = new URLSearchParams();
  params.set('offset', String(Math.max(0, Number(offset) || 0)));
  if (limit != null) params.set('limit', String(Math.max(1, Number(limit) || 1)));
  if (version) params.set('version', String(version));
  return params.toString();
};

const normalizePagedFeed = (data) => ({
  items: Array.isArray(data?.items) ? data.items : [],
  artists: Array.isArray(data?.artists) ? data.artists : [],
  hasMore: Boolean(data?.hasMore),
  nextOffset: Number(data?.nextOffset) || 0,
  total: Number.isFinite(Number(data?.total)) ? Number(data.total) : null,
  version: data?.version || null,
  source: data?.source || 'computed',
});

export const fetchPagedViewerMusicHomeFeed = async ({
  isLoggedIn,
  localHistory,
  offset = 0,
  limit,
  version,
  signal,
} = {}) => {
  const query = toPageQuery({ offset, limit, version });
  if (isLoggedIn) {
    const res = await musicHomeFeedFetch(`/music-home-feed?${query}`, { signal });
    return normalizePagedFeed(await parseJson(res));
  }
  const history = localHistory != null ? localHistory : getListenHistory();
  const res = await musicHomeFeedFetch(`/music-home-feed/guest?${query}`, {
    method: 'POST',
    signal,
    body: JSON.stringify({
      localHistory: Array.isArray(history) ? history : [],
      offset: Math.max(0, Number(offset) || 0),
      ...(limit != null ? { limit: Math.max(1, Number(limit) || 1) } : {}),
      ...(version ? { version } : {}),
    }),
  });
  return normalizePagedFeed(await parseJson(res));
};

/**
 * Qidiruv modali -> Musiqa -> "Siz uchun tavsiyalar" uchun alohida paged + hydrated endpoint.
 * GET  /api/music-home-feed/search-for-you
 * POST /api/music-home-feed/search-for-you/guest
 */
export const fetchPagedSearchModalMusicForYou = async ({
  isLoggedIn,
  localHistory,
  offset = 0,
  limit = 10,
  version,
  signal,
} = {}) => {
  const safeOffset = Math.max(0, Number(offset) || 0);
  const safeLimit = Math.min(40, Math.max(1, Number(limit) || 10));
  const query = toPageQuery({ offset: safeOffset, limit: safeLimit, version });
  if (isLoggedIn) {
    const res = await musicHomeFeedFetch(`/music-home-feed/search-for-you?${query}`, { signal });
    return normalizePagedFeed(await parseJson(res));
  }
  const history = localHistory != null ? localHistory : getListenHistory();
  const res = await musicHomeFeedFetch(`/music-home-feed/search-for-you/guest?${query}`, {
    method: 'POST',
    signal,
    body: JSON.stringify({
      localHistory: Array.isArray(history) ? history : [],
      offset: safeOffset,
      limit: safeLimit,
      ...(version ? { version } : {}),
    }),
  });
  return normalizePagedFeed(await parseJson(res));
};

/**
 * Kanal qidiruv modali + kanal .chanel-music-grid "Siz uchun tavsiyalar" uchun alohida paged + hydrated endpoint.
 * GET  /api/music-home-feed/channel/:channelId/search-for-you
 * POST /api/music-home-feed/channel/:channelId/search-for-you/guest
 */
export const fetchPagedChannelSearchMusicForYou = async ({
  channelId,
  isLoggedIn,
  localHistory,
  offset = 0,
  limit = 10,
  version,
  signal,
} = {}) => {
  const id = String(channelId || '').trim();
  if (!id) {
    return { items: [], artists: [], hasMore: false, nextOffset: 0, total: 0, version: null, source: 'empty' };
  }
  const safeOffset = Math.max(0, Number(offset) || 0);
  const safeLimit = Math.min(40, Math.max(1, Number(limit) || 10));
  const query = toPageQuery({ offset: safeOffset, limit: safeLimit, version });
  const base = `${channelPath(id)}/search-for-you`;

  if (isLoggedIn) {
    const res = await musicHomeFeedFetch(`${base}?${query}`, { signal });
    return normalizePagedFeed(await parseJson(res));
  }
  const history = localHistory != null ? localHistory : getListenHistory();
  const res = await musicHomeFeedFetch(`${base}/guest?${query}`, {
    method: 'POST',
    signal,
    body: JSON.stringify({
      localHistory: Array.isArray(history) ? history : [],
      offset: safeOffset,
      limit: safeLimit,
      ...(version ? { version } : {}),
    }),
  });
  return normalizePagedFeed(await parseJson(res));
};
