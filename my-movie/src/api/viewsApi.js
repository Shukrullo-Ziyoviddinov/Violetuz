import { resolveApiBaseUrl } from './apiBase';

const API_BASE_URL = resolveApiBaseUrl();

const viewsFetch = (path, options = {}) =>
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
    const err = new Error(body?.message || 'View request failed');
    err.status = response.status;
    err.details = body?.details;
    throw err;
  }
  return body?.data ?? body;
};

const TYPE_ALIASES = Object.freeze({
  movie: 'movie',
  music: 'music',
  klip: 'klip',
  clip: 'klip',
  konsert: 'konsert',
  concert: 'konsert',
  triller: 'triller',
  trailer: 'trailer',
  album: 'album',
  movietrailer: 'trailer',
  movieshorts: 'movieShorts',
  movieshort: 'movieShorts',
  musicshorts: 'musicshorts',
  musicshort: 'musicshorts',
  post: 'post',
});

const normalizeViewKey = ({ id, type } = {}) => {
  const compact = String(type || '')
    .trim()
    .replace(/_/g, '')
    .toLowerCase();
  const safeType = TYPE_ALIASES[compact] || String(type || '').trim();
  const itemId = id == null ? '' : String(id).trim();
  if (!safeType || !itemId) return null;
  return { safeType, itemId, cacheKey: `${safeType}:${itemId}` };
};

const VIEW_COUNT_TTL_MS = 2 * 60_000;
const MAX_VIEW_COUNT_CACHE = 800;
const BATCH_WINDOW_MS = 25;
const BATCH_CHUNK_SIZE = 100;

const viewCountCache = new Map();
const inflightByKey = new Map();
let pendingQueue = [];
let batchTimer = null;

export const readCachedViewCount = ({ id, type } = {}) => {
  const norm = normalizeViewKey({ id, type });
  if (!norm) return null;
  const hit = viewCountCache.get(norm.cacheKey);
  if (!hit) return null;
  if (Date.now() >= hit.expiresAt) {
    viewCountCache.delete(norm.cacheKey);
    return null;
  }
  return hit.viewCount;
};

export const writeCachedViewCount = ({ id, type } = {}, viewCount) => {
  const norm = normalizeViewKey({ id, type });
  if (!norm) return;
  if (!viewCountCache.has(norm.cacheKey) && viewCountCache.size >= MAX_VIEW_COUNT_CACHE) {
    const oldest = viewCountCache.keys().next().value;
    if (oldest !== undefined) viewCountCache.delete(oldest);
  }
  viewCountCache.set(norm.cacheKey, {
    viewCount: Math.max(0, Number(viewCount) || 0),
    expiresAt: Date.now() + VIEW_COUNT_TTL_MS,
  });
};

/** Jami ko‘rishlar soni (bitta element, fallback / legacy) */
export const fetchViewCount = async ({ id, type }) => {
  const q = new URLSearchParams({
    id: String(id),
    type: String(type),
  });
  const res = await viewsFetch(`/views/count?${q}`);
  const data = await parseJson(res);
  writeCachedViewCount({ id, type }, data?.viewCount);
  return data;
};

export const fetchViewCountsBatchRequest = async (items = []) => {
  const res = await viewsFetch('/views/counts', {
    method: 'POST',
    body: JSON.stringify({ items }),
  });
  return parseJson(res);
};

const flushPendingBatch = () => {
  batchTimer = null;
  const entries = pendingQueue;
  pendingQueue = [];
  if (!entries.length) return;

  for (let i = 0; i < entries.length; i += BATCH_CHUNK_SIZE) {
    const chunk = entries.slice(i, i + BATCH_CHUNK_SIZE);
    const payload = chunk.map((item) => ({ id: item.itemId, type: item.safeType }));

    fetchViewCountsBatchRequest(payload)
      .then((data) => {
        const counts = data?.counts || {};
        for (const item of chunk) {
          const count = Number(counts[item.cacheKey]) || 0;
          writeCachedViewCount({ id: item.itemId, type: item.safeType }, count);
          inflightByKey.delete(item.cacheKey);
          item.resolve({ viewCount: count, id: item.itemId, type: item.safeType });
        }
      })
      .catch(async (err) => {
        if (err?.status === 404) {
          await Promise.all(
            chunk.map(async (item) => {
              try {
                const single = await fetchViewCount({ id: item.itemId, type: item.safeType });
                item.resolve(single);
              } catch (singleErr) {
                item.reject(singleErr);
              } finally {
                inflightByKey.delete(item.cacheKey);
              }
            })
          );
          return;
        }
        for (const item of chunk) {
          inflightByKey.delete(item.cacheKey);
          item.reject(err);
        }
      });
  }
};

/**
 * Bir kadrda chiqqan barcha <ViewCount record={false} /> so‘rovlarini
 * avtomatik 1 ta POST /api/views/counts so‘roviga birlashtiradi va keshlaydi.
 */
export const fetchViewCountBatched = ({ id, type } = {}) => {
  const norm = normalizeViewKey({ id, type });
  if (!norm) return Promise.resolve({ viewCount: 0 });

  const cached = readCachedViewCount({ id: norm.itemId, type: norm.safeType });
  if (cached !== null) {
    return Promise.resolve({ viewCount: cached, id: norm.itemId, type: norm.safeType });
  }

  const existing = inflightByKey.get(norm.cacheKey);
  if (existing) return existing;

  const promise = new Promise((resolve, reject) => {
    pendingQueue.push({
      ...norm,
      resolve,
      reject,
    });
    if (batchTimer === null) {
      batchTimer = setTimeout(flushPendingBatch, BATCH_WINDOW_MS);
    }
  });

  inflightByKey.set(norm.cacheKey, promise);
  return promise;
};

/**
 * Login user uchun ko‘rishni yozadi (bir user + id = bir marta).
 * Movie affinity uchun emas — WatchModal → /recommendations/progress.
 * @param {{ id: string|number, type: string }} params
 * @returns {Promise<{ viewCount: number, recorded: boolean }>}
 */
export const recordViewRequest = async ({ id, type } = {}) => {
  const res = await viewsFetch('/views', {
    method: 'POST',
    body: JSON.stringify({ id, type }),
  });
  const data = await parseJson(res);
  if (data?.viewCount != null) {
    writeCachedViewCount({ id, type }, data.viewCount);
  }
  return data;
};
