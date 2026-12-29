import {
  normalizeMoviesPayload,
  normalizeMovieSectionsPayload,
  normalizeHomeContentPayload,
  isMovieLike,
} from './moviesValidation';
import { resolveApiBaseUrl } from './apiBase';

const API_BASE_URL = resolveApiBaseUrl();

const fetchJson = async (url, signal) => {
  const res = await fetch(url, { credentials: 'include', ...(signal ? { signal } : {}) });
  if (!res.ok) {
    const error = new Error(`Movies API error: ${res.status}`);
    error.status = res.status;
    throw error;
  }
  return res.json();
};

export async function fetchMovieSoundtrackWindow(movieId, kind, { offset, limit, version, signal }) {
  const query = new URLSearchParams({ kind, offset: String(offset), limit: String(limit) });
  if (version) query.set('version', version);
  const result = await fetchJson(`${API_BASE_URL}/movies/${encodeURIComponent(movieId)}/soundtracks?${query}`, signal);
  const page = result?.data;
  if (!Array.isArray(page?.items) || !Number.isSafeInteger(page.nextOffset) ||
      !Number.isSafeInteger(page.total) || typeof page.hasMore !== 'boolean' || typeof page.version !== 'string') {
    throw new Error('Invalid soundtrack window');
  }
  return page;
}

export const fetchAllMovies = async () => {
  const data = await fetchJson(`${API_BASE_URL}/movies`);
  return normalizeMoviesPayload(data);
};

export const fetchMovieFilterMetadata = async () => {
  const data = await fetchJson(`${API_BASE_URL}/movies?view=filters`);
  return normalizeMoviesPayload(data);
};

export const fetchHomeMovieCards = async ({ ids, signal } = {}) => {
  const query = new URLSearchParams({ view: 'home' });
  if (ids?.length) query.set('ids', ids.join(','));
  const cards = normalizeMoviesPayload(await fetchJson(`${API_BASE_URL}/movies?${query}`, signal));
  if (!ids?.length) return cards;
  const wanted = new Set(ids.map(String));
  return cards.filter((card) => wanted.has(String(card.id)));
};

export const fetchMovieCardsByActor = async (actorId, signal) => {
  const query = new URLSearchParams({ view: 'home', actorId: String(actorId) });
  return normalizeMoviesPayload(await fetchJson(`${API_BASE_URL}/movies?${query}`, signal));
};

export const fetchTopRatedMovieWindow = async ({ offset, limit, version, filters, signal }) => {
  const query = new URLSearchParams({ offset: String(offset), limit: String(limit) });
  if (version) query.set('version', version);
  if (filters) query.set('filters', JSON.stringify(filters));
  const result = await fetchJson(`${API_BASE_URL}/movies/top-rated?${query}`, signal);
  const page = result?.data;
  if (!Array.isArray(page?.movies) || !Number.isSafeInteger(page.nextOffset) ||
      typeof page.hasMore !== 'boolean' || typeof page.version !== 'string') {
    throw new Error('Invalid top-rated movies response');
  }
  return page;
};

export const fetchCatalogMoviesWindow = async ({ offset = 0, limit = 24, filters, signal } = {}) => {
  const query = new URLSearchParams({ offset: String(offset), limit: String(limit) });
  if (filters) query.set('filters', JSON.stringify(filters));
  const result = await fetchJson(`${API_BASE_URL}/movies/window?${query}`, signal);
  const page = result?.data;
  if (!Array.isArray(page?.items) || !Number.isSafeInteger(page.nextOffset) ||
      typeof page.hasMore !== 'boolean') {
    throw new Error('Invalid movies window response');
  }
  return {
    items: normalizeMoviesPayload(page.items),
    nextOffset: page.nextOffset,
    hasMore: page.hasMore,
    total: Number.isSafeInteger(page.total) ? page.total : page.nextOffset,
  };
};

export const fetchMoviesByCategory = async (categoryName) => {
  const query = new URLSearchParams({ categoryName });
  const data = await fetchJson(`${API_BASE_URL}/movies?${query.toString()}`);
  return normalizeMoviesPayload(data);
};

export const fetchMovieById = async (id, signal, { view } = {}) => {
  const query = view ? `?${new URLSearchParams({ view })}` : '';
  const data = await fetchJson(`${API_BASE_URL}/movies/${id}${query}`, signal);
  return isMovieLike(data?.data) ? data.data : null;
};

export async function fetchMovieEpisodeWindow(movieId, season, lang, { offset, limit, version, signal }) {
  const query = new URLSearchParams({ season: String(season), lang, offset: String(offset), limit: String(limit) });
  if (version) query.set('version', version);
  const result = await fetchJson(`${API_BASE_URL}/movies/${encodeURIComponent(movieId)}/episodes?${query}`, signal);
  const page = result?.data;
  if (!Array.isArray(page?.items) || !Number.isSafeInteger(page.nextOffset) ||
      !Number.isSafeInteger(page.total) || typeof page.hasMore !== 'boolean' || typeof page.version !== 'string') {
    throw new Error('Invalid episode window');
  }
  return page;
}

export async function fetchMovieMediaWindow(movieId, kind, { offset, limit, version, signal, gallery = false }) {
  const query = new URLSearchParams({ kind });
  if (gallery) query.set('view', 'gallery');
  else {
    query.set('offset', String(offset));
    query.set('limit', String(limit));
  }
  if (version) query.set('version', version);
  const result = await fetchJson(`${API_BASE_URL}/movies/${encodeURIComponent(movieId)}/media?${query}`, signal);
  const page = result?.data;
  if (!Array.isArray(page?.items) || !Number.isSafeInteger(page.nextOffset) ||
      !Number.isSafeInteger(page.total) || typeof page.hasMore !== 'boolean' || typeof page.version !== 'string') {
    throw new Error('Invalid movie media window');
  }
  return page;
}
export const fetchMovieCastCounts = async (id, signal) => {
  const result = await fetchJson(`${API_BASE_URL}/movies/${id}/cast-counts`, signal);
  return new Map((result.data ?? []).map(({ actorId, count }) => [String(actorId), count]));
};

export const fetchMovieSections = async ({ signal } = {}) => {
  const data = await fetchJson(`${API_BASE_URL}/movie-sections`, signal);
  return normalizeMovieSectionsPayload(data);
};

export const fetchHomeContent = async ({ signal } = {}) => {
  const data = await fetchJson(`${API_BASE_URL}/movie-sections/home-content`, signal);
  return normalizeHomeContentPayload(data);
};
