/**
 * Music category recommendations API.
 * Faqat Music Home sectionlari (categoryNameMusic × contentType) uchun.
 * SimilarSongs / RecommendedClips / AlbumsForYou — ulanmaydi.
 */
import { resolveApiBaseUrl } from './apiBase';
import { getListenHistory as getMusicGuestListenHistory } from '../utils/localStorage/guestHistory/musicGuestHistory';

const API_BASE_URL = resolveApiBaseUrl();

const musicRecFetch = (path, options = {}) =>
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
    const err = new Error(body?.message || 'Music recommendations request failed');
    err.status = response.status;
    err.details = body?.details;
    throw err;
  }
  return body?.data ?? body;
};

/**
 * Personalized list for a categoryNameMusic section (login).
 *
 * @param {Object} opts
 * @param {string} opts.category — categoryNameMusic
 * @param {string} [opts.contentType] — music|album|clip|concert (scoped cache)
 * @param {number} [opts.limit]
 * @param {boolean} [opts.hydrate]
 * @param {boolean} [opts.lazy]
 * @returns {Promise<{ items: Array, itemsHydrated: Array, source?: string, queuedRefresh?: boolean }>}
 */
export const fetchMusicCategoryRecommendations = async ({
  category,
  contentType,
  limit = 120,
  hydrate = true,
  lazy = false,
} = {}) => {
  const categoryKey = String(category || '').trim();
  if (!categoryKey) {
    throw new Error('categoryNameMusic is required');
  }

  const query = new URLSearchParams();
  if (limit) query.set('limit', String(limit));
  if (hydrate === false) query.set('hydrate', 'false');
  if (lazy) query.set('lazy', '1');
  const typeKey = String(contentType || '').trim();
  if (typeKey) query.set('contentType', typeKey);

  const res = await musicRecFetch(
    `/music-recommendations/${encodeURIComponent(categoryKey)}?${query.toString()}`
  );
  const data = await parseJson(res);
  const itemsHydrated = Array.isArray(data?.itemsHydrated) ? data.itemsHydrated : [];

  return {
    itemsHydrated,
    items: Array.isArray(data?.items) ? data.items : [],
    source: data?.source,
    category: data?.category || data?.categoryNameMusic || categoryKey,
    contentType: data?.contentType || typeKey || null,
    generatedAt: data?.generatedAt || null,
    queuedRefresh: Boolean(data?.queuedRefresh),
    alpha: data?.alpha,
    experienceCount: data?.experienceCount,
  };
};

/**
 * Guest blend — POST /music-recommendations/:category/guest
 * localHistory bo‘sh → α≈0 trending; tarix bor → personal+trending.
 */
export const fetchGuestMusicCategoryRecommendations = async ({
  category,
  contentType,
  localHistory = [],
  limit = 120,
  hydrate = true,
} = {}) => {
  const categoryKey = String(category || '').trim();
  if (!categoryKey) {
    throw new Error('categoryNameMusic is required');
  }

  const typeKey = String(contentType || '').trim();
  const history = Array.isArray(localHistory) ? localHistory : [];

  const res = await musicRecFetch(
    `/music-recommendations/${encodeURIComponent(categoryKey)}/guest`,
    {
      method: 'POST',
      body: JSON.stringify({
        localHistory: history,
        contentType: typeKey || undefined,
        limit,
        hydrate,
      }),
    }
  );
  const data = await parseJson(res);
  const itemsHydrated = Array.isArray(data?.itemsHydrated) ? data.itemsHydrated : [];

  return {
    itemsHydrated,
    items: Array.isArray(data?.items) ? data.items : [],
    source: data?.source,
    category: data?.category || data?.categoryNameMusic || categoryKey,
    contentType: data?.contentType || typeKey || null,
    generatedAt: data?.generatedAt || null,
    queuedRefresh: false,
    alpha: data?.alpha,
    experienceCount: data?.experienceCount,
  };
};

/**
 * Login → GET (mavjud). Guest → POST /guest + local listen history.
 */
export const fetchViewerMusicCategoryRecommendations = async ({
  isLoggedIn,
  category,
  contentType,
  limit = 120,
  hydrate = true,
  lazy = false,
  localHistory,
} = {}) => {
  if (isLoggedIn) {
    return fetchMusicCategoryRecommendations({
      category,
      contentType,
      limit,
      hydrate,
      lazy,
    });
  }

  const history =
    localHistory != null ? localHistory : getMusicGuestListenHistory();

  return fetchGuestMusicCategoryRecommendations({
    category,
    contentType,
    localHistory: history,
    limit,
    hydrate,
  });
};

/**
 * Listen progress upsert (≥10s → tinglandi + affinity).
 * POST /api/music-recommendations/progress
 */
export const reportMusicProgress = async ({
  contentType,
  contentId,
  listenedSeconds,
  completionRate,
  durationSec,
  category,
  trackId,
  trackListenedSeconds,
  albumDurationSec,
} = {}) => {
  const res = await musicRecFetch('/music-recommendations/progress', {
    method: 'POST',
    body: JSON.stringify({
      contentType,
      contentId,
      id: contentId,
      listenedSeconds,
      completionRate,
      durationSec,
      category,
      categoryNameMusic: category,
      trackId,
      albumSongId: trackId,
      trackListenedSeconds,
      albumDurationSec,
    }),
  });
  return parseJson(res);
};

/** Defaults — server scoringWeights.progress (music) bilan sync. */
export const DEFAULT_MUSIC_PROGRESS_CONFIG = Object.freeze({
  minListenedSeconds: 10,
  shortCompleteRatio: 0.8,
  affinityMinDelta: 0.1,
  likeEnabledTypes: Object.freeze(['clip', 'concert']),
});

/**
 * GET /api/music-recommendations/config/progress
 */
export const fetchMusicProgressConfig = async () => {
  const res = await musicRecFetch('/music-recommendations/config/progress');
  const data = await parseJson(res);
  return {
    minListenedSeconds:
      Number(data?.minListenedSeconds) || DEFAULT_MUSIC_PROGRESS_CONFIG.minListenedSeconds,
    shortCompleteRatio:
      Number(data?.shortCompleteRatio) || DEFAULT_MUSIC_PROGRESS_CONFIG.shortCompleteRatio,
    affinityMinDelta:
      Number(data?.affinityMinDelta) || DEFAULT_MUSIC_PROGRESS_CONFIG.affinityMinDelta,
    likeEnabledTypes: Array.isArray(data?.likeEnabledTypes)
      ? data.likeEnabledTypes
      : [...DEFAULT_MUSIC_PROGRESS_CONFIG.likeEnabledTypes],
  };
};

/**
 * Haftaning top musiqalari (public): GET /api/music-recommendations/weekly-top
 * Limit/oyna server configda. Artist weekly API ga tegilmaydi.
 *
 * @param {{ limit?: number }} [opts]
 * @returns {Promise<{ items: Array<{ contentKey: string, contentId: string, viewCount: number, listenedSeconds: number, rank: number }>, windowDays?: number, limit?: number, minViews?: number, contentType?: string, source?: string }>}
 */
/**
 * Kanal sahifasidagi haftaning top musiqalari.
 * GET /api/music-recommendations/weekly-top/channel/:channelId
 * Tartib serverdagi umumiy weekly hisob. Limit so‘rovda yuborilmaydi.
 */
export const fetchChannelWeeklyTopMusic = async (channelId) => {
  const id = encodeURIComponent(String(channelId || '').trim());
  const res = await musicRecFetch(`/music-recommendations/weekly-top/channel/${id}`);
  const data = await parseJson(res);
  const items = Array.isArray(data?.items) ? data.items : [];

  return {
    items,
    windowDays: data?.windowDays,
    limit: data?.limit,
    minViews: data?.minViews,
    contentType: data?.contentType,
    source: data?.source || (items.length ? 'channel_weekly_top_music' : 'empty'),
  };
};

export const fetchWeeklyTopMusic = async ({ limit } = {}) => {
  const query = new URLSearchParams();
  if (limit) query.set('limit', String(limit));

  const path = query.toString()
    ? `/music-recommendations/weekly-top?${query.toString()}`
    : '/music-recommendations/weekly-top';

  const res = await musicRecFetch(path);
  const data = await parseJson(res);
  const items = Array.isArray(data?.items) ? data.items : [];

  return {
    items,
    windowDays: data?.windowDays,
    limit: data?.limit,
    minViews: data?.minViews,
    contentType: data?.contentType,
    source: data?.source || (items.length ? 'weekly_top_music' : 'empty'),
  };
};

/**
 * Oyning top musiqalari (public): GET /api/music-recommendations/monthly-top
 * Tartib serverdagi shared rankerda. Limit/oyna oylik configda.
 *
 * @param {{ limit?: number }} [opts]
 * @returns {Promise<{ items: Array<{ contentKey: string, contentId: string, viewCount: number, listenedSeconds: number, rank: number }>, windowDays?: number, limit?: number, minViews?: number, contentType?: string, source?: string }>}
 */
export const fetchMonthlyTopMusic = async ({ limit } = {}) => {
  const query = new URLSearchParams();
  if (limit) query.set('limit', String(limit));

  const path = query.toString()
    ? `/music-recommendations/monthly-top?${query.toString()}`
    : '/music-recommendations/monthly-top';

  const res = await musicRecFetch(path);
  const data = await parseJson(res);
  const items = Array.isArray(data?.items) ? data.items : [];

  return {
    items,
    windowDays: data?.windowDays,
    limit: data?.limit,
    minViews: data?.minViews,
    contentType: data?.contentType,
    source: data?.source || (items.length ? 'monthly_top_music' : 'empty'),
  };
};

/**
 * Mashhur albomlar (public): GET /api/music-recommendations/popular-albums
 * ListenEvent album, oyna/limit server configda (30 kun, max 20).
 *
 * @param {{ limit?: number }} [opts]
 * @returns {Promise<{ items: Array<{ contentKey: string, contentId: string, viewCount: number, listenedSeconds: number, rank: number }>, windowDays?: number, limit?: number, minViews?: number, contentType?: string, source?: string }>}
 */
export const fetchPopularAlbums = async ({ limit } = {}) => {
  const query = new URLSearchParams();
  if (limit) query.set('limit', String(limit));

  const path = query.toString()
    ? `/music-recommendations/popular-albums?${query.toString()}`
    : '/music-recommendations/popular-albums';

  const res = await musicRecFetch(path);
  const data = await parseJson(res);
  const items = Array.isArray(data?.items) ? data.items : [];

  return {
    items,
    windowDays: data?.windowDays,
    limit: data?.limit,
    minViews: data?.minViews,
    contentType: data?.contentType,
    source: data?.source || (items.length ? 'popular_albums' : 'empty'),
  };
};

/**
 * Mashhur kliplar (public): GET /api/music-recommendations/popular-clips
 * ListenEvent clip, oyna/limit server configda (30 kun, max 20).
 *
 * @param {{ limit?: number }} [opts]
 * @returns {Promise<{ items: Array<{ contentKey: string, contentId: string, viewCount: number, listenedSeconds: number, rank: number }>, windowDays?: number, limit?: number, minViews?: number, contentType?: string, source?: string }>}
 */
export const fetchPopularClips = async ({ limit } = {}) => {
  const query = new URLSearchParams();
  if (limit) query.set('limit', String(limit));

  const path = query.toString()
    ? `/music-recommendations/popular-clips?${query.toString()}`
    : '/music-recommendations/popular-clips';

  const res = await musicRecFetch(path);
  const data = await parseJson(res);
  const items = Array.isArray(data?.items) ? data.items : [];

  return {
    items,
    windowDays: data?.windowDays,
    limit: data?.limit,
    minViews: data?.minViews,
    contentType: data?.contentType,
    source: data?.source || (items.length ? 'popular_clips' : 'empty'),
  };
};

/**
 * Hozir trendda (public): GET /api/music-recommendations/most-listened
 * Oxirgi 7 kun, limit server configda (max 20). Hafta/oy top 10 dan alohida.
 *
 * @param {{ limit?: number }} [opts]
 * @returns {Promise<{ items: Array<{ contentKey: string, contentId: string, viewCount: number, listenedSeconds: number, rank: number }>, windowDays?: number, limit?: number, minViews?: number, contentType?: string, source?: string }>}
 */
export const fetchMostListenedMusic = async ({ limit } = {}) => {
  const query = new URLSearchParams();
  if (limit) query.set('limit', String(limit));

  const path = query.toString()
    ? `/music-recommendations/most-listened?${query.toString()}`
    : '/music-recommendations/most-listened';

  const res = await musicRecFetch(path);
  const data = await parseJson(res);
  const items = Array.isArray(data?.items) ? data.items : [];

  return {
    items,
    windowDays: data?.windowDays,
    limit: data?.limit,
    minViews: data?.minViews,
    contentType: data?.contentType,
    source: data?.source || (items.length ? 'most_listened_music' : 'empty'),
  };
};

/**
 * Hafta + oy top (public): GET /api/music-recommendations/top-charts
 * Music page da bitta so‘rov — ikkala blok shu javobdan o‘qiydi.
 *
 * @param {{ limit?: number }} [opts]
 */
export const fetchMusicTopCharts = async ({ limit } = {}) => {
  const query = new URLSearchParams();
  if (limit) query.set('limit', String(limit));

  const path = query.toString()
    ? `/music-recommendations/top-charts?${query.toString()}`
    : '/music-recommendations/top-charts';

  const res = await musicRecFetch(path);
  const data = await parseJson(res);
  const weeklyItems = Array.isArray(data?.weekly?.items) ? data.weekly.items : [];
  const monthlyItems = Array.isArray(data?.monthly?.items)
    ? data.monthly.items
    : [];

  return {
    weekly: {
      items: weeklyItems,
      windowDays: data?.weekly?.windowDays,
      limit: data?.weekly?.limit,
      minViews: data?.weekly?.minViews,
      contentType: data?.weekly?.contentType,
      source: data?.weekly?.source || (weeklyItems.length ? 'weekly_top_music' : 'empty'),
    },
    monthly: {
      items: monthlyItems,
      windowDays: data?.monthly?.windowDays,
      limit: data?.monthly?.limit,
      minViews: data?.monthly?.minViews,
      contentType: data?.monthly?.contentType,
      source:
        data?.monthly?.source || (monthlyItems.length ? 'monthly_top_music' : 'empty'),
    },
    source: data?.source || (weeklyItems.length || monthlyItems.length ? 'top_music_charts' : 'empty'),
  };
};

/** wishlistType / reaction type → engine contentType */
export const wishlistTypeToContentType = (wishlistType) => {
  const raw = String(wishlistType || '')
    .trim()
    .toLowerCase();
  if (raw === 'klip' || raw === 'clip') return 'clip';
  if (raw === 'konsert' || raw === 'concert') return 'concert';
  if (raw === 'album' || raw === 'musicalbom') return 'album';
  if (raw === 'music') return 'music';
  return '';
};

const normalizePagedRec = (data) => ({
  items: Array.isArray(data?.items) ? data.items : [],
  artists: Array.isArray(data?.artists) ? data.artists : [],
  hasMore: Boolean(data?.hasMore),
  nextOffset: Number(data?.nextOffset) || 0,
  total: Number.isFinite(Number(data?.total)) ? Number(data.total) : null,
  version: data?.version || null,
  status: data?.status || 'ready',
  source: data?.source || 'ready',
});

export const fetchPagedMusicRecommendationList = async (
  endpoint,
  { offset = 0, limit, totalLimit, version, signal } = {}
) => {
  const query = new URLSearchParams();
  query.set('offset', String(Math.max(0, Number(offset) || 0)));
  if (limit != null) query.set('limit', String(Math.max(1, Number(limit) || 1)));
  if (totalLimit != null) query.set('totalLimit', String(Math.max(1, Number(totalLimit) || 1)));
  if (version) query.set('version', String(version));

  const res = await musicRecFetch(`/music-recommendations/${endpoint}?${query.toString()}`, {
    signal,
  });
  return normalizePagedRec(await parseJson(res));
};

export const fetchPagedViewerMusicCategoryRecommendations = async ({
  category,
  contentType,
  isLoggedIn,
  localHistory,
  offset = 0,
  limit,
  totalLimit = 120,
  version,
  hydrate = false,
  lazy = false,
  signal,
} = {}) => {
  const categoryKey = String(category || '').trim();
  if (!categoryKey) throw new Error('categoryNameMusic is required');

  const typeKey = String(contentType || '').trim();
  const query = new URLSearchParams();
  query.set('offset', String(Math.max(0, Number(offset) || 0)));
  if (limit != null) query.set('limit', String(Math.max(1, Number(limit) || 1)));
  if (totalLimit != null) query.set('totalLimit', String(totalLimit));
  if (version) query.set('version', String(version));
  if (typeKey) query.set('contentType', typeKey);

  if (isLoggedIn) {
    if (hydrate === false) query.set('hydrate', 'false');
    if (lazy) query.set('lazy', '1');
    const res = await musicRecFetch(
      `/music-recommendations/${encodeURIComponent(categoryKey)}?${query.toString()}`,
      { signal }
    );
    return normalizePagedRec(await parseJson(res));
  }

  const history = localHistory != null ? localHistory : getMusicGuestListenHistory();
  const res = await musicRecFetch(
    `/music-recommendations/${encodeURIComponent(categoryKey)}/guest?${query.toString()}`,
    {
      method: 'POST',
      signal,
      body: JSON.stringify({
        localHistory: Array.isArray(history) ? history : [],
        contentType: typeKey || undefined,
        offset: Math.max(0, Number(offset) || 0),
        ...(limit != null ? { limit: Math.max(1, Number(limit) || 1) } : {}),
        ...(totalLimit != null ? { totalLimit } : {}),
        ...(version ? { version } : {}),
        hydrate,
      }),
    }
  );
  return normalizePagedRec(await parseJson(res));
};
