import { useEffect, useState } from 'react';

const DB_NAME = 'violet-content-share-media';
const DB_VERSION = 1;
const STORE_NAME = 'media';
const MAX_ITEMS = 240;

const memoryUrls = new Map();
const inFlight = new Map();
const failedUrls = new Set();
let dbPromise = null;

const cleanUrl = (raw) => {
  const text = String(raw || '').trim();
  if (!text) return '';
  const hashAt = text.indexOf('#');
  return hashAt >= 0 ? text.slice(0, hashAt) : text;
};

const openDb = () => {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'url' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
};

const idbGet = async (key) => {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
};

const idbPut = async (key, blob) => {
  const db = await openDb();
  if (!db || !blob) return;
  await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({ url: key, blob, updatedAt: Date.now() });
      const countReq = store.count();
      countReq.onsuccess = () => {
        const excess = Number(countReq.result || 0) - MAX_ITEMS;
        if (excess <= 0) return;
        let left = excess;
        const idx = store.index('updatedAt');
        const cursorReq = idx.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor || left <= 0) return;
          const oldUrl = cursor.primaryKey;
          cursor.delete();
          left -= 1;
          const obj = memoryUrls.get(oldUrl);
          if (obj) {
            URL.revokeObjectURL(obj);
            memoryUrls.delete(oldUrl);
          }
          cursor.continue();
        };
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
};

const idbDelete = async (keys) => {
  const db = await openDb();
  if (!db || !keys.length) return;
  await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      keys.forEach((key) => store.delete(key));
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
};

const rememberBlob = (key, blob) => {
  if (!key || !blob) return '';
  const existing = memoryUrls.get(key);
  if (existing) return existing;
  const objUrl = URL.createObjectURL(blob);
  memoryUrls.set(key, objUrl);
  return objUrl;
};

export const peekCachedMediaUrl = (rawUrl) => {
  const key = cleanUrl(rawUrl);
  return key ? (memoryUrls.get(key) || '') : '';
};

export const getCachedMediaUrl = async (rawUrl) => {
  const key = cleanUrl(rawUrl);
  if (!key) return '';
  const mem = memoryUrls.get(key);
  if (mem) return mem;
  const record = await idbGet(key);
  if (record?.blob) return rememberBlob(key, record.blob);
  return '';
};

const fetchImageBlob = async (key) => {
  try {
    const res = await fetch(key, { mode: 'cors', credentials: 'omit' });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob || !blob.size || !String(blob.type || '').startsWith('image/')) return null;
    return blob;
  } catch {
    return null;
  }
};

const captureVideoFrameBlob = (key) => new Promise((resolve) => {
  if (typeof document === 'undefined') {
    resolve(null);
    return;
  }
  const video = document.createElement('video');
  let settled = false;
  let timer = null;
  const finish = (blob) => {
    if (settled) return;
    settled = true;
    if (timer) window.clearTimeout(timer);
    video.removeAttribute('src');
    try { video.load(); } catch {}
    resolve(blob || null);
  };
  timer = window.setTimeout(() => finish(null), 9000);
  video.crossOrigin = 'anonymous';
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.preload = 'auto';

  const snap = () => {
    try {
      const w = video.videoWidth || 0;
      const h = video.videoHeight || 0;
      if (!w || !h) {
        finish(null);
        return;
      }
      const scale = Math.min(1, 360 / Math.max(w, h));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        finish(null);
        return;
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => finish(blob), 'image/jpeg', 0.82);
    } catch {
      finish(null);
    }
  };

  video.onloadedmetadata = () => {
    try {
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
      video.currentTime = Math.min(0.2, dur * 0.1);
    } catch {
      snap();
    }
  };
  video.onseeked = snap;
  video.onloadeddata = () => {
    if (video.readyState >= 2 && video.currentTime === 0) {
      snap();
    }
  };
  video.onerror = () => finish(null);
  video.src = key;
});

export const ensureCachedMediaUrl = async (rawUrl, { isVideo = false } = {}) => {
  const key = cleanUrl(rawUrl);
  if (!key || key.startsWith('blob:') || key.startsWith('data:')) return key;
  const cached = await getCachedMediaUrl(key);
  if (cached) return cached;
  if (failedUrls.has(key)) return '';
  if (inFlight.has(key)) return inFlight.get(key);

  const job = (async () => {
    const blob = isVideo ? await captureVideoFrameBlob(key) : await fetchImageBlob(key);
    if (!blob) {
      failedUrls.add(key);
      return '';
    }
    const objUrl = rememberBlob(key, blob);
    void idbPut(key, blob);
    return objUrl;
  })();

  inFlight.set(key, job);
  try {
    return await job;
  } finally {
    inFlight.delete(key);
  }
};

export const saveCachedMediaBlob = async (rawUrl, blob) => {
  const key = cleanUrl(rawUrl);
  if (!key || !blob || !blob.size) return '';
  const objUrl = rememberBlob(key, blob);
  await idbPut(key, blob);
  return objUrl;
};

export const useCachedMediaSrc = (rawUrl, { isVideo = false, passive = false } = {}) => {
  const key = cleanUrl(rawUrl);
  const [state, setState] = useState(() => {
    const hit = peekCachedMediaUrl(key);
    return { src: hit, ready: !key || Boolean(hit) };
  });

  useEffect(() => {
    if (!key) {
      setState({ src: '', ready: true });
      return undefined;
    }
    const hit = peekCachedMediaUrl(key);
    if (hit) {
      setState({ src: hit, ready: true });
      return undefined;
    }
    let alive = true;
    setState({ src: '', ready: false });
    getCachedMediaUrl(key).then((found) => {
      if (!alive) return;
      if (found) {
        setState({ src: found, ready: true });
        return;
      }
      setState({ src: '', ready: true });
      if (!passive) {
        ensureCachedMediaUrl(key, { isVideo }).then((next) => {
          if (alive && next) setState({ src: next, ready: true });
        });
      }
    });
    return () => {
      alive = false;
    };
  }, [key, isVideo, passive]);

  return state;
};

export const useCachedMediaList = (rawUrls) => {
  const list = Array.isArray(rawUrls) ? rawUrls.map(cleanUrl).filter(Boolean) : [];
  const listKey = list.join('|');
  const [resolved, setResolved] = useState(() => list.map((key) => peekCachedMediaUrl(key) || key));

  useEffect(() => {
    const keys = listKey ? listKey.split('|') : [];
    if (!keys.length) {
      setResolved([]);
      return undefined;
    }
    setResolved(keys.map((key) => peekCachedMediaUrl(key) || key));
    let alive = true;
    Promise.all(keys.map((key) => ensureCachedMediaUrl(key))).then((results) => {
      if (!alive) return;
      setResolved(keys.map((key, index) => results[index] || peekCachedMediaUrl(key) || key));
    });
    return () => {
      alive = false;
    };
  }, [listKey]);

  return resolved;
};

export const collectContentShareUrls = (items) => {
  const list = Array.isArray(items) ? items : [items];
  const out = new Set();
  for (const item of list) {
    const card = item?.contentShare || item;
    if (!card || typeof card !== 'object') continue;
    const poster = card.poster;
    if (typeof poster === 'string') {
      const k = cleanUrl(poster);
      if (k) out.add(k);
    } else if (poster && typeof poster === 'object') {
      const uz = cleanUrl(poster.uz);
      const ru = cleanUrl(poster.ru);
      if (uz) out.add(uz);
      if (ru) out.add(ru);
    }
    if (Array.isArray(card.covers)) {
      for (const cover of card.covers) {
        const k = cleanUrl(cover);
        if (k) out.add(k);
      }
    }
    if (card.post && typeof card.post === 'object') {
      const avatar = cleanUrl(card.post.channel?.avatar);
      if (avatar) out.add(avatar);
      if (Array.isArray(card.post.media)) {
        for (const entry of card.post.media) {
          const mediaUrl = cleanUrl(entry?.type === 'video' ? entry?.thumbnail : entry?.url);
          if (mediaUrl) out.add(mediaUrl);
        }
      }
    }
  }
  return [...out];
};

export const evictContentShareMedia = async (urls) => {
  const keys = (Array.isArray(urls) ? urls : [urls]).map(cleanUrl).filter(Boolean);
  if (!keys.length) return;
  for (const key of keys) {
    failedUrls.delete(key);
    const obj = memoryUrls.get(key);
    if (obj) {
      URL.revokeObjectURL(obj);
      memoryUrls.delete(key);
    }
  }
  await idbDelete(keys);
};

export const evictUnusedContentShareMedia = async (removedItems, remainingMessages = []) => {
  const candidates = collectContentShareUrls(removedItems);
  if (!candidates.length) return;
  const stillUsed = new Set(collectContentShareUrls(remainingMessages));
  const toDrop = candidates.filter((url) => !stillUsed.has(url));
  if (toDrop.length) {
    await evictContentShareMedia(toDrop);
  }
};
