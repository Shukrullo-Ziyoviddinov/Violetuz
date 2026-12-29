/**
 * "Siz uchun albomlar" lentasi.
 * GET /api/album-home-feed — cookie.
 * POST /api/album-home-feed/guest — localHistory, bazaga yozilmaydi.
 * music-home-feed klientiga ulanmaydi.
 */
import { resolveApiBaseUrl } from './apiBase';
import { getListenHistory } from '../utils/localStorage/guestHistory/musicGuestHistory';

const API_BASE_URL = resolveApiBaseUrl();

const albumRows = (localHistory) =>
  (Array.isArray(localHistory) ? localHistory : []).filter((row) => row?.ct === 'album');

const albumHomeFeedFetch = (path, options = {}) =>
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
    const err = new Error(body?.message || 'Album home feed request failed');
    err.status = response.status;
    throw err;
  }
  return body?.data ?? body;
};

export const fetchLoginAlbumHomeFeed = async () => {
  const res = await albumHomeFeedFetch('/album-home-feed');
  const data = await parseJson(res);
  return {
    albums: Array.isArray(data?.albums) ? data.albums : [],
    source: data?.source || 'computed',
  };
};

export const fetchGuestAlbumHomeFeed = async (localHistory = []) => {
  const res = await albumHomeFeedFetch('/album-home-feed/guest', {
    method: 'POST',
    body: JSON.stringify({
      localHistory: albumRows(localHistory),
    }),
  });
  const data = await parseJson(res);
  return {
    albums: Array.isArray(data?.albums) ? data.albums : [],
    source: data?.source || 'guest',
  };
};

export const fetchViewerAlbumHomeFeed = async ({ isLoggedIn, localHistory } = {}) => {
  if (isLoggedIn) return fetchLoginAlbumHomeFeed();
  const history = localHistory != null ? localHistory : getListenHistory();
  return fetchGuestAlbumHomeFeed(history);
};

const toPageQuery = ({ offset = 0, limit, version } = {}) => {
  const params = new URLSearchParams();
  params.set('offset', String(Math.max(0, Number(offset) || 0)));
  if (limit != null) params.set('limit', String(Math.max(1, Number(limit) || 1)));
  if (version) params.set('version', String(version));
  return params.toString();
};

const normalizePagedAlbums = (data) => ({
  items: Array.isArray(data?.items) ? data.items : [],
  artists: Array.isArray(data?.artists) ? data.artists : [],
  hasMore: Boolean(data?.hasMore),
  nextOffset: Number(data?.nextOffset) || 0,
  total: Number.isFinite(Number(data?.total)) ? Number(data.total) : null,
  version: data?.version || null,
  source: data?.source || 'computed',
});

export const fetchPagedViewerAlbumHomeFeed = async ({
  isLoggedIn,
  localHistory,
  offset = 0,
  limit,
  version,
  signal,
} = {}) => {
  const query = toPageQuery({ offset, limit, version });
  if (isLoggedIn) {
    const res = await albumHomeFeedFetch(`/album-home-feed?${query}`, { signal });
    return normalizePagedAlbums(await parseJson(res));
  }
  const history = localHistory != null ? localHistory : getListenHistory();
  const res = await albumHomeFeedFetch(`/album-home-feed/guest?${query}`, {
    method: 'POST',
    signal,
    body: JSON.stringify({
      localHistory: albumRows(history),
      offset: Math.max(0, Number(offset) || 0),
      ...(limit != null ? { limit: Math.max(1, Number(limit) || 1) } : {}),
      ...(version ? { version } : {}),
    }),
  });
  return normalizePagedAlbums(await parseJson(res));
};
