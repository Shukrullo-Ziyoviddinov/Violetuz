/**
 * Movie detail "Shunga o'xshash" — GET /movies/:movieId/similar (cache).
 * recommendation / home-feed API lariga ulanmaydi.
 */
import { resolveApiBaseUrl } from './apiBase';

const API_BASE_URL = resolveApiBaseUrl();

/**
 * @param {string|number} movieId
 * @param {{ limit?: number, signal?: AbortSignal }} [options]
 * @returns {Promise<object[]>}
 */
const fetchSimilarData = async (movieId, options = {}) => {
  const id = movieId == null ? '' : String(movieId).trim();
  if (!id) return null;

  const params = new URLSearchParams();
  const limit = Number(options.limit);
  if (Number.isFinite(limit) && limit > 0) {
    params.set('limit', String(Math.floor(limit)));
  }
  if (options.offset != null) params.set('offset', String(options.offset));
  if (options.version) params.set('version', options.version);
  if (options.excludeIds?.length) params.set('exclude', options.excludeIds.join(','));
  if (options.view) params.set('view', options.view);

  const query = params.toString();
  const url = `${API_BASE_URL}/movies/${encodeURIComponent(id)}/similar${
    query ? `?${query}` : ''
  }`;

  const response = await fetch(url, { credentials: 'include', signal: options.signal });
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok || payload?.success === false) {
    const err = new Error(payload?.message || 'Similar movies request failed');
    err.status = response.status;
    throw err;
  }

  return payload?.data;
};

export const fetchSimilarMovies = async (movieId, options = {}) => {
  const movies = (await fetchSimilarData(movieId, options))?.movies;
  return Array.isArray(movies) ? movies : [];
};

export async function fetchSimilarMovieWindow(movieId, options) {
  const data = await fetchSimilarData(movieId, options);
  if (!Array.isArray(data?.movies) || !Number.isSafeInteger(data.nextOffset) ||
      typeof data.hasMore !== 'boolean' || typeof data.version !== 'string') {
    throw new Error('Invalid similar movie window');
  }
  return { items: data.movies, nextOffset: data.nextOffset, hasMore: data.hasMore, version: data.version, total: data.total, remaining: data.remaining };
}

export async function fetchSimilarMovieFilters(movieId, signal) {
  return fetchSimilarMovies(movieId, { view: 'filters', signal });
}
