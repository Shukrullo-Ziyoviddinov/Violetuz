import { resolveApiBaseUrl } from './apiBase';
import { getWatchHistory as getMovieGuestWatchHistory } from '../utils/localStorage/guestHistory/movieGuestHistory';

const API_BASE_URL = resolveApiBaseUrl();

const isSimilarTrailer = (item) =>
  item &&
  typeof item === 'object' &&
  item.movieId != null &&
  item.id != null &&
  item.trailers;

const normalizeSimilarTrailers = (payload) => {
  const list = Array.isArray(payload?.data) ? payload.data : [];
  return list.filter(isSimilarTrailer);
};

const fetchJson = async (url, options = {}) => {
  const res = await fetch(url, {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });
  if (!res.ok) {
    const error = new Error(`Similar trailers API error: ${res.status}`);
    error.status = res.status;
    throw error;
  }
  return res.json();
};

export const fetchLoginSimilarTrailers = async () => {
  const data = await fetchJson(`${API_BASE_URL}/similar-trailers`);
  return normalizeSimilarTrailers(data);
};

export const fetchGuestSimilarTrailers = async ({ localHistory } = {}) => {
  const history = localHistory != null ? localHistory : getMovieGuestWatchHistory();
  const data = await fetchJson(`${API_BASE_URL}/similar-trailers/guest`, {
    method: 'POST',
    body: JSON.stringify({
      localHistory: Array.isArray(history) ? history : [],
    }),
  });
  return normalizeSimilarTrailers(data);
};

/**
 * Hisob: GET, cookie. Mehmon: POST local tarix. Local hisobga yozilmaydi.
 * @param {{ isLoggedIn?: boolean, localHistory?: unknown }} [opts]
 */
export const fetchSimilarTrailers = async ({ isLoggedIn = false, localHistory } = {}) => {
  if (isLoggedIn) return fetchLoginSimilarTrailers();
  return fetchGuestSimilarTrailers({ localHistory });
};

export const fetchSimilarTrailerWindow = async ({
  isLoggedIn = false,
  localHistory,
  offset = 0,
  limit = 6,
  version,
  signal,
} = {}) => {
  const windowParams = { offset, limit, ...(version ? { version } : {}) };
  let result;
  if (isLoggedIn) {
    const query = new URLSearchParams(windowParams).toString();
    result = await fetchJson(`${API_BASE_URL}/similar-trailers?${query}`, { signal });
  } else {
    const history = localHistory != null ? localHistory : getMovieGuestWatchHistory();
    result = await fetchJson(`${API_BASE_URL}/similar-trailers/guest`, {
      method: 'POST',
      signal,
      body: JSON.stringify({
        localHistory: Array.isArray(history) ? history : [],
        ...windowParams,
      }),
    });
  }
  const page = result?.data;
  if (!Array.isArray(page?.items) || !Number.isSafeInteger(page.nextOffset)) {
    throw new Error('Invalid similar trailers window response');
  }
  return {
    ...page,
    items: page.items.filter(isSimilarTrailer),
  };
};
