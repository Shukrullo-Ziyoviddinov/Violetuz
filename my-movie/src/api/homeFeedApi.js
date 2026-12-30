/**
 * "Siz uchun" lentasi.
 * GET /api/home-feed — cookie.
 * POST /api/home-feed/guest — localHistory, bazaga yozilmaydi.
 */
import { resolveApiBaseUrl } from './apiBase';
import { getWatchHistory as getMovieGuestWatchHistory } from '../utils/localStorage/guestHistory/movieGuestHistory';

const API_BASE_URL = resolveApiBaseUrl();

const homeFeedFetch = (path, options = {}) =>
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
    const err = new Error(body?.message || 'Home feed request failed');
    err.status = response.status;
    throw err;
  }
  return body?.data ?? body;
};

export const fetchLoginHomeFeed = async () => {
  const res = await homeFeedFetch('/home-feed');
  const data = await parseJson(res);
  return {
    movies: Array.isArray(data?.movies) ? data.movies : [],
    source: data?.source || 'computed',
  };
};

export const fetchGuestHomeFeed = async (localHistory = []) => {
  const res = await homeFeedFetch('/home-feed/guest', {
    method: 'POST',
    body: JSON.stringify({
      localHistory: Array.isArray(localHistory) ? localHistory : [],
    }),
  });
  const data = await parseJson(res);
  return {
    movies: Array.isArray(data?.movies) ? data.movies : [],
    source: data?.source || 'guest',
  };
};

const channelPath = (channelId) => {
  const id = String(channelId || '').trim();
  return `/home-feed/channel/${encodeURIComponent(id)}`;
};

export const fetchChannelLoginHomeFeed = async (channelId) => {
  const res = await homeFeedFetch(channelPath(channelId));
  const data = await parseJson(res);
  return {
    movies: Array.isArray(data?.movies) ? data.movies : [],
    source: data?.source || 'channel',
  };
};

export const fetchChannelGuestHomeFeed = async (channelId, localHistory = []) => {
  const res = await homeFeedFetch(`${channelPath(channelId)}/guest`, {
    method: 'POST',
    body: JSON.stringify({
      localHistory: Array.isArray(localHistory) ? localHistory : [],
    }),
  });
  const data = await parseJson(res);
  return {
    movies: Array.isArray(data?.movies) ? data.movies : [],
    source: data?.source || 'channel_guest',
  };
};

export const fetchChannelViewerHomeFeed = async ({ channelId, isLoggedIn, localHistory } = {}) => {
  if (isLoggedIn) return fetchChannelLoginHomeFeed(channelId);
  const history = localHistory != null ? localHistory : getMovieGuestWatchHistory();
  return fetchChannelGuestHomeFeed(channelId, history);
};

export const fetchViewerHomeFeed = async ({ isLoggedIn, localHistory } = {}) => {
  if (isLoggedIn) return fetchLoginHomeFeed();
  const history = localHistory != null ? localHistory : getMovieGuestWatchHistory();
  return fetchGuestHomeFeed(history);
};

const isLocalized = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** title va homeImg bor qator karta. Aks holda eski { movieId } qatori. */
export const isHomeFeedCard = (row) =>
  isLocalized(row?.title) && isLocalized(row?.homeImg);

const toPageMovie = (row) => {
  if (!row || typeof row !== 'object') return null;
  const movieId = String(row.movieId ?? row.id ?? '').trim();
  if (!movieId) return null;
  if (!isHomeFeedCard(row)) return { movieId };
  const countries = Array.isArray(row.specs?.countries)
    ? row.specs.countries.map((item) => String(item).trim()).filter(Boolean)
    : [];
  return {
    movieId,
    id: row.id != null && row.id !== '' ? row.id : movieId,
    title: row.title,
    homeImg: row.homeImg,
    category: row.category != null ? String(row.category) : '',
    rating: row.rating ?? null,
    ratingImdb: row.ratingImdb ?? null,
    ageRestriction: row.ageRestriction ?? null,
    specs: {
      year: row.specs?.year ?? null,
      countries,
    },
    filterGenre: Array.isArray(row.filterGenre)
      ? row.filterGenre.map((item) => String(item).trim()).filter(Boolean)
      : [],
  };
};

const normalizePage = (data, offset = 0) => {
  const movies = (Array.isArray(data?.movies) ? data.movies : [])
    .map(toPageMovie)
    .filter(Boolean);
  const rawNext = Number(data?.nextOffset);
  const nextOffset = Number.isFinite(rawNext)
    ? Math.max(0, rawNext)
    : Math.max(0, Number(offset) || 0) + movies.length;
  return {
    movies,
    hasMore: Boolean(data?.hasMore),
    nextOffset,
    version: data?.version,
    genres: Array.isArray(data?.genres)
      ? data.genres.map((item) => String(item).trim()).filter(Boolean)
      : [],
    source: data?.source || 'computed',
  };
};

const excludeParam = (excludeIds) =>
  (Array.isArray(excludeIds) ? excludeIds : [])
    .map((id) => String(id).trim())
    .filter(Boolean);

/**
 * Movie detail sahifasi. Home lenta chaqiruvi bu funksiyadan o'tmaydi.
 * offset/limit berilmasa to'liq lenta qaytmaydi — sahifa majburiy.
 */
export const fetchViewerHomeFeedPage = async ({
  isLoggedIn,
  localHistory,
  offset = 0,
  limit = 10,
  excludeIds = [],
  genre = '',
  signal,
  version,
  includeGenres = true,
} = {}) => {
  const exclude = excludeParam(excludeIds);
  const selectedGenre = String(genre || '').trim();
  const genreValue = selectedGenre && selectedGenre !== 'all' ? selectedGenre : '';
  if (isLoggedIn) {
    const params = new URLSearchParams();
    params.set('offset', String(Math.max(0, Number(offset) || 0)));
    params.set('limit', String(Math.max(1, Number(limit) || 10)));
    if (exclude.length) params.set('exclude', exclude.join(','));
    if (genreValue) params.set('genre', genreValue);
    if (version) params.set('version', version);
    if (!includeGenres) params.set('includeGenres', 'false');
    const res = await homeFeedFetch(`/home-feed?${params.toString()}`, { signal });
    return normalizePage(await parseJson(res), offset);
  }

  const history = localHistory != null ? localHistory : getMovieGuestWatchHistory();
  const res = await homeFeedFetch('/home-feed/guest', {
    method: 'POST',
    signal,
    body: JSON.stringify({
      localHistory: Array.isArray(history) ? history : [],
      offset: Math.max(0, Number(offset) || 0),
      limit: Math.max(1, Number(limit) || 10),
      exclude,
      ...(version ? { version } : {}),
      ...(genreValue ? { genre: genreValue } : {}),
      ...(!includeGenres ? { includeGenres: false } : {}),
    }),
  });
  return normalizePage(await parseJson(res), offset);
};

/**
 * Qidiruv modali (.search-modal-tavsiya-list) uchun alohida paged + hydrated endpoint.
 * GET  /api/home-feed/search-tavsiya
 * POST /api/home-feed/search-tavsiya/guest
 */
export const fetchSearchModalTavsiyaPage = async ({
  isLoggedIn,
  localHistory,
  offset = 0,
  limit = 12,
  version,
  signal,
} = {}) => {
  const safeOffset = Math.max(0, Number(offset) || 0);
  const safeLimit = Math.min(40, Math.max(1, Number(limit) || 12));
  if (isLoggedIn) {
    const params = new URLSearchParams({
      offset: String(safeOffset),
      limit: String(safeLimit),
    });
    if (version) params.set('version', version);
    const res = await homeFeedFetch(`/home-feed/search-tavsiya?${params.toString()}`, { signal });
    return normalizePage(await parseJson(res), safeOffset);
  }

  const history = localHistory != null ? localHistory : getMovieGuestWatchHistory();
  const res = await homeFeedFetch('/home-feed/search-tavsiya/guest', {
    method: 'POST',
    signal,
    body: JSON.stringify({
      localHistory: Array.isArray(history) ? history : [],
      offset: safeOffset,
      limit: safeLimit,
      ...(version ? { version } : {}),
    }),
  });
  return normalizePage(await parseJson(res), safeOffset);
};

/**
 * Kanal qidiruv modali (.search-modal-tavsiya-list) uchun alohida paged + hydrated endpoint.
 * GET  /api/home-feed/channel/:channelId/search-tavsiya
 * POST /api/home-feed/channel/:channelId/search-tavsiya/guest
 */
export const fetchChannelSearchTavsiyaPage = async ({
  channelId,
  isLoggedIn,
  localHistory,
  offset = 0,
  limit = 12,
  version,
  signal,
} = {}) => {
  const id = String(channelId || '').trim();
  if (!id) {
    return { movies: [], hasMore: false, nextOffset: 0, genres: [], source: 'empty' };
  }
  const safeOffset = Math.max(0, Number(offset) || 0);
  const safeLimit = Math.min(40, Math.max(1, Number(limit) || 12));
  const base = `${channelPath(id)}/search-tavsiya`;

  if (isLoggedIn) {
    const params = new URLSearchParams({
      offset: String(safeOffset),
      limit: String(safeLimit),
    });
    if (version) params.set('version', version);
    const res = await homeFeedFetch(`${base}?${params.toString()}`, { signal });
    return normalizePage(await parseJson(res), safeOffset);
  }

  const history = localHistory != null ? localHistory : getMovieGuestWatchHistory();
  const res = await homeFeedFetch(`${base}/guest`, {
    method: 'POST',
    signal,
    body: JSON.stringify({
      localHistory: Array.isArray(history) ? history : [],
      offset: safeOffset,
      limit: safeLimit,
      ...(version ? { version } : {}),
    }),
  });
  return normalizePage(await parseJson(res), safeOffset);
};
