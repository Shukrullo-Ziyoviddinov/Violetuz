/**
 * Category-based personalized recommendations API.
 * Faqat movie.categoryName bo‘limlari uchun (RecommendedPage / home sections).
 * SearchModalTavsiya, topRated, similar, nav chips (filterCategory) — ulanmaydi.
 */
import { resolveApiBaseUrl } from './apiBase';
import { getWatchHistory as getMovieGuestWatchHistory } from '../utils/localStorage/guestHistory/movieGuestHistory';

const API_BASE_URL = resolveApiBaseUrl();

const recommendationsFetch = (path, options = {}) =>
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
    const err = new Error(body?.message || 'Recommendations request failed');
    err.status = response.status;
    err.details = body?.details;
    throw err;
  }
  return body?.data ?? body;
};

/**
 * Faqat haqiqiy categoryName bo‘limlari uchun kalit qaytaradi.
 * Nav chip (romantika, komediya, …) → null.
 *
 * @param {Object} params
 * @param {string} [params.pathname]
 * @param {string} [params.categoryId]
 * @param {string[]} [params.sectionCategoryNames] — movie-sections.categoryName list
 * @returns {string|null}
 */
export const resolveRecommendationCategoryKey = ({
  pathname = '',
  categoryId = null,
  sectionCategoryNames = [],
} = {}) => {
  if (String(pathname).startsWith('/similar-movies')) return null;
  if (String(pathname).startsWith('/studio/')) return null;
  if (categoryId === 'topRated') return null;
  // /recommended — bo‘lim filteri emas (categoryName "movies" olib tashlangan)
  if (pathname === '/recommended') return null;

  const known = new Set(
    (sectionCategoryNames || []).filter((name) => typeof name === 'string' && name.trim())
  );

  const id = typeof categoryId === 'string' ? categoryId.trim() : '';
  if (!id) return null;

  // Faqat home/section categoryName (actionMovies, koreaDrama, anime, …)
  if (known.has(id)) return id;

  return null;
};

/**
 * Personalized list for a categoryName section.
 * Auth cookie/Bearer yetarli — server req.authUser dan oladi.
 *
 * @param {Object} opts
 * @param {string} opts.category
 * @param {number} [opts.limit]
 * @param {boolean} [opts.hydrate]
 * @param {boolean} [opts.lazy] — Home: sync precompute o‘rniga queue + SWR
 * @returns {Promise<{ movies: Array, source?: string, category?: string, items?: Array, queuedRefresh?: boolean }>}
 */
export const fetchCategoryRecommendations = async ({
  category,
  limit = 120,
  hydrate = true,
  lazy = false,
} = {}) => {
  const categoryKey = String(category || '').trim();
  if (!categoryKey) {
    throw new Error('category is required');
  }

  const query = new URLSearchParams();
  if (limit) query.set('limit', String(limit));
  if (hydrate === false) query.set('hydrate', 'false');
  if (lazy) query.set('lazy', '1');

  const res = await recommendationsFetch(
    `/recommendations/${encodeURIComponent(categoryKey)}?${query.toString()}`
  );
  const data = await parseJson(res);
  const movies = Array.isArray(data?.movies) ? data.movies : [];

  return {
    movies,
    source: data?.source,
    category: data?.category || categoryKey,
    items: Array.isArray(data?.items) ? data.items : [],
    generatedAt: data?.generatedAt || null,
    queuedRefresh: Boolean(data?.queuedRefresh),
    alpha: data?.alpha,
    experienceCount: data?.experienceCount,
  };
};

/**
 * Guest personalized / trending blend — POST /recommendations/:category/guest
 * localHistory bo‘sh bo‘lsa ham chaqiriladi (α≈0 → trending og‘irligi).
 * DB’ga yozilmaydi.
 *
 * @param {Object} opts
 * @param {string} opts.category
 * @param {Array<{m,c,r,t}>} [opts.localHistory]
 * @param {number} [opts.limit]
 * @param {boolean} [opts.hydrate]
 */
export const fetchGuestCategoryRecommendations = async ({
  category,
  localHistory = [],
  limit = 120,
  hydrate = true,
} = {}) => {
  const categoryKey = String(category || '').trim();
  if (!categoryKey) {
    throw new Error('category is required');
  }

  const history = Array.isArray(localHistory) ? localHistory : [];

  const res = await recommendationsFetch(
    `/recommendations/${encodeURIComponent(categoryKey)}/guest`,
    {
      method: 'POST',
      body: JSON.stringify({
        localHistory: history,
        limit,
        hydrate,
      }),
    }
  );
  const data = await parseJson(res);
  const movies = Array.isArray(data?.movies) ? data.movies : [];

  return {
    movies,
    source: data?.source,
    category: data?.category || categoryKey,
    items: Array.isArray(data?.items) ? data.items : [],
    generatedAt: data?.generatedAt || null,
    queuedRefresh: false,
    alpha: data?.alpha,
    experienceCount: data?.experienceCount,
  };
};

/** Fetch a versioned window from the category ranking. */
export const fetchCategoryRecommendationWindow = async ({
  category, isLoggedIn, localHistory, offset, limit, version, signal, filters,
}) => {
  const path = `/recommendations/${encodeURIComponent(category)}`;
  const paging = { offset, limit, version, filters };
  if (!isLoggedIn) {
    return parseJson(await recommendationsFetch(`${path}/guest`, {
      method: 'POST',
      signal,
      body: JSON.stringify({ ...paging, localHistory }),
    }));
  }
  const query = new URLSearchParams({ offset: String(offset), limit: String(limit) });
  if (version) query.set('version', version);
  if (filters) query.set('filters', JSON.stringify(filters));
  return parseJson(await recommendationsFetch(`${path}?${query}`, { signal }));
};

/** Fetch the category recommendations for the current viewer. */
export const fetchViewerCategoryRecommendations = async ({
  isLoggedIn,
  category,
  limit = 120,
  hydrate = true,
  lazy = false,
  localHistory,
} = {}) => {
  if (isLoggedIn) {
    return fetchCategoryRecommendations({ category, limit, hydrate, lazy });
  }

  const history =
    localHistory != null ? localHistory : getMovieGuestWatchHistory();

  return fetchGuestCategoryRecommendations({
    category,
    localHistory: history,
    limit,
    hydrate,
  });
};

/**
 * Watch progress upsert (max completion / watchedSeconds).
 * POST /api/recommendations/progress
 */
export const reportMovieProgress = async ({
  movieId,
  watchedSeconds,
  completionRate,
  durationSec,
  category,
} = {}) => {
  const res = await recommendationsFetch('/recommendations/progress', {
    method: 'POST',
    body: JSON.stringify({
      movieId: movieId ?? undefined,
      id: movieId ?? undefined,
      watchedSeconds,
      completionRate,
      durationSec,
      category,
    }),
  });
  return parseJson(res);
};

/** Defaults — server `scoringWeights.progress` bilan sync (fallback). */
export const DEFAULT_PROGRESS_CONFIG = Object.freeze({
  minWatchedSeconds: 300,
  shortFilmCompleteRatio: 0.8,
  affinityMinDelta: 0.1,
});

/**
 * Server threshold knobs (FE/BE copy-paste drift oldini olish).
 * GET /api/recommendations/config/progress
 */
/**
 * Haftaning top filmlari (public): GET /api/recommendations/weekly-top
 * Limit/oyna server configda. Login GET va guest POST ga tegilmaydi.
 *
 * @param {{ limit?: number }} [opts]
 * @returns {Promise<{ movies: Array<{ movieId: string, viewCount: number, watchedSeconds: number, rank: number }>, windowDays?: number, limit?: number, minViews?: number, source?: string }>}
 */
/**
 * Kanal sahifasidagi haftaning top filmlari.
 * GET /api/recommendations/weekly-top/channel/:channelId
 * Tartib serverdagi umumiy weekly hisob. Limit so‘rovda yuborilmaydi.
 */
export const fetchChannelWeeklyTopMovies = async (channelId) => {
  const id = encodeURIComponent(String(channelId || '').trim());
  const res = await recommendationsFetch(`/recommendations/weekly-top/channel/${id}`);
  const data = await parseJson(res);
  const movies = Array.isArray(data?.movies) ? data.movies : [];

  return {
    movies,
    windowDays: data?.windowDays,
    limit: data?.limit,
    minViews: data?.minViews,
    source: data?.source,
  };
};

export const fetchPagedChannelWeeklyTopMovies = async ({
  channelId,
  offset = 0,
  limit = 6,
  version,
  signal,
} = {}) => {
  const channel = String(channelId || '').trim();
  if (!channel) {
    return { items: [], hasMore: false, nextOffset: 0, total: 0, version: null, source: 'empty' };
  }
  const safeOffset = Math.max(0, Number(offset) || 0);
  const safeLimit = Math.min(20, Math.max(1, Number(limit) || 6));
  const query = new URLSearchParams({
    offset: String(safeOffset),
    limit: String(safeLimit),
  });
  if (version) query.set('version', String(version));

  const res = await recommendationsFetch(
    `/recommendations/weekly-top/channel/${encodeURIComponent(channel)}?${query.toString()}`,
    signal ? { signal } : {}
  );
  const data = await parseJson(res);
  const movies = Array.isArray(data?.movies) ? data.movies : [];

  return {
    items: movies,
    hasMore: Boolean(data?.hasMore),
    nextOffset: Number.isFinite(Number(data?.nextOffset))
      ? Math.max(0, Number(data.nextOffset))
      : safeOffset + movies.length,
    total: Number.isFinite(Number(data?.total)) ? Number(data.total) : movies.length,
    version: data?.version || null,
    source: data?.source || (movies.length ? 'channel_weekly_top_movies' : 'empty'),
  };
};

export const fetchWeeklyTopMovies = async ({ limit, signal } = {}) => {
  const query = new URLSearchParams();
  if (limit) query.set('limit', String(limit));

  const path = query.toString()
    ? `/recommendations/weekly-top?${query.toString()}`
    : '/recommendations/weekly-top';

  const res = await recommendationsFetch(path, signal ? { signal } : {});
  const data = await parseJson(res);
  const movies = Array.isArray(data?.movies) ? data.movies : [];

  return {
    movies,
    windowDays: data?.windowDays,
    limit: data?.limit,
    minViews: data?.minViews,
    source: data?.source || (movies.length ? 'weekly_top_movies' : 'empty'),
  };
};

/**
 * Oyning top filmlari (public): GET /api/recommendations/monthly-top
 * Tartib serverdagi weekly rankerda. Limit/oyna oylik configda.
 *
 * @param {{ limit?: number }} [opts]
 */
export const fetchMonthlyTopMovies = async ({ limit, signal } = {}) => {
  const query = new URLSearchParams();
  if (limit) query.set('limit', String(limit));

  const path = query.toString()
    ? `/recommendations/monthly-top?${query.toString()}`
    : '/recommendations/monthly-top';

  const res = await recommendationsFetch(path, signal ? { signal } : {});
  const data = await parseJson(res);
  const movies = Array.isArray(data?.movies) ? data.movies : [];

  return {
    movies,
    windowDays: data?.windowDays,
    limit: data?.limit,
    minViews: data?.minViews,
    source: data?.source || (movies.length ? 'monthly_top_movies' : 'empty'),
  };
};

/**
 * Hozir trendda (public): GET /api/recommendations/most-watched
 * Oxirgi 7 kun, limit 20. Hafta/oy top 10 endpointiga ulanmaydi.
 *
 * @param {{ limit?: number, channelId?: string }} [opts]
 */
export const fetchMostWatchedMovies = async ({ limit, channelId, hydrate = false, signal } = {}) => {
  const query = new URLSearchParams();
  if (limit) query.set('limit', String(limit));
  const channel = String(channelId || '').trim();
  if (channel) query.set('channelId', channel);
  if (hydrate) query.set('hydrate', '1');

  const path = query.toString()
    ? `/recommendations/most-watched?${query.toString()}`
    : '/recommendations/most-watched';

  const res = await recommendationsFetch(path, signal ? { signal } : {});
  const data = await parseJson(res);
  const movies = Array.isArray(data?.movies) ? data.movies : [];

  return {
    movies,
    windowDays: data?.windowDays,
    limit: data?.limit,
    minViews: data?.minViews,
    source: data?.source || (movies.length ? 'most_watched_movies' : 'empty'),
  };
};

export const fetchPagedMostWatchedMovies = async ({
  offset = 0,
  limit = 10,
  totalLimit,
  channelId = '',
  version,
  signal,
} = {}) => {
  const safeOffset = Math.max(0, Number(offset) || 0);
  const safeLimit = Math.min(40, Math.max(1, Number(limit) || 10));
  const query = new URLSearchParams({
    offset: String(safeOffset),
    limit: String(safeLimit),
  });
  if (totalLimit) query.set('totalLimit', String(totalLimit));
  const channel = String(channelId || '').trim();
  if (channel) query.set('channelId', channel);
  if (version) query.set('version', String(version));

  const res = await recommendationsFetch(
    `/recommendations/most-watched?${query.toString()}`,
    signal ? { signal } : {}
  );
  const data = await parseJson(res);
  const movies = Array.isArray(data?.movies) ? data.movies : [];

  return {
    items: movies,
    hasMore: Boolean(data?.hasMore),
    nextOffset: Number.isFinite(Number(data?.nextOffset))
      ? Math.max(0, Number(data.nextOffset))
      : safeOffset + movies.length,
    total: Number.isFinite(Number(data?.total)) ? Number(data.total) : movies.length,
    version: data?.version || null,
    source: data?.source || (movies.length ? 'most_watched_movies' : 'empty'),
  };
};

export const fetchProgressConfig = async () => {
  const res = await recommendationsFetch('/recommendations/config/progress');
  const data = await parseJson(res);
  return {
    minWatchedSeconds:
      Number(data?.minWatchedSeconds) || DEFAULT_PROGRESS_CONFIG.minWatchedSeconds,
    shortFilmCompleteRatio:
      Number(data?.shortFilmCompleteRatio) ||
      DEFAULT_PROGRESS_CONFIG.shortFilmCompleteRatio,
    affinityMinDelta:
      Number(data?.affinityMinDelta) || DEFAULT_PROGRESS_CONFIG.affinityMinDelta,
  };
};
