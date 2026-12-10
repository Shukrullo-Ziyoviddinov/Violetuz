const colorMemory = new Map();
const inflight = new Map();
const watchers = new Map();
const STORAGE = 'violet-dom-color-v1';
const STORE_MAX = 80;
let storeHydrated = false;

export const colorImageKey = (imageSrc) => {
  const raw = String(imageSrc || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw) || raw.startsWith('data:') || raw.startsWith('blob:')) return raw;
  if (typeof window === 'undefined') return raw;
  return `${window.location.origin}${raw.startsWith('/') ? raw : `/${raw}`}`;
};

const hydrateStore = () => {
  if (storeHydrated || typeof localStorage === 'undefined') return;
  storeHydrated = true;
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE) || '{}');
    Object.entries(raw).forEach(([key, color]) => {
      if (key && color && Number.isFinite(color.r) && Number.isFinite(color.g) && Number.isFinite(color.b)) {
        colorMemory.set(key, color);
      }
    });
  } catch {
    /* ignore */
  }
};

const persistColor = (key, color) => {
  if (typeof localStorage === 'undefined') return;
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE) || '{}');
    delete raw[key];
    raw[key] = color;
    const keys = Object.keys(raw);
    if (keys.length > STORE_MAX) {
      keys.slice(0, keys.length - STORE_MAX).forEach((old) => {
        delete raw[old];
      });
    }
    localStorage.setItem(STORAGE, JSON.stringify(raw));
  } catch {
    /* ignore */
  }
};

const notifyColor = (key, color) => {
  const set = watchers.get(key);
  if (!set) return;
  set.forEach((fn) => fn(color));
};

export const watchDominantColor = (imageSrc, fn) => {
  const key = colorImageKey(imageSrc);
  if (!key || typeof fn !== 'function') return () => {};
  let set = watchers.get(key);
  if (!set) {
    set = new Set();
    watchers.set(key, set);
  }
  set.add(fn);
  return () => {
    set.delete(fn);
    if (!set.size) watchers.delete(key);
  };
};

export const peekDominantColor = (imageSrc) => {
  hydrateStore();
  const key = colorImageKey(imageSrc);
  if (!key) return null;
  return colorMemory.get(key) || null;
};

const rememberColor = (key, color) => {
  if (!key || !color) return color;
  colorMemory.set(key, color);
  persistColor(key, color);
  notifyColor(key, color);
  return color;
};

const samplePixels = (data, size) => {
  const colorCount = {};
  const quantize = (v) => Math.round(v / 20) * 20;
  const centerStart = Math.floor(size * 0.2);
  const centerEnd = Math.floor(size * 0.8);
  let fallbackR = 0;
  let fallbackG = 0;
  let fallbackB = 0;
  let fallbackN = 0;

  for (let y = centerStart; y < centerEnd; y += 2) {
    for (let x = centerStart; x < centerEnd; x += 2) {
      const i = (y * size + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a < 200) continue;
      fallbackR += r;
      fallbackG += g;
      fallbackB += b;
      fallbackN += 1;
      const brightness = (r + g + b) / 3;
      if (brightness < 25 || brightness > 230) continue;
      const swatch = `${quantize(r)},${quantize(g)},${quantize(b)}`;
      colorCount[swatch] = (colorCount[swatch] || 0) + 1;
    }
  }

  let maxCount = 0;
  let dominantKey = '';
  for (const [swatch, count] of Object.entries(colorCount)) {
    if (count > maxCount) {
      maxCount = count;
      dominantKey = swatch;
    }
  }

  let r;
  let g;
  let b;
  if (dominantKey) {
    [r, g, b] = dominantKey.split(',').map(Number);
  } else if (fallbackN) {
    r = Math.round(fallbackR / fallbackN);
    g = Math.round(fallbackG / fallbackN);
    b = Math.round(fallbackB / fallbackN);
  } else {
    return null;
  }

  const maxC = Math.max(r, g, b);
  const scale = maxC > 0 ? 140 / maxC : 1;
  return {
    r: Math.round(Math.min(255, Math.max(0, r * scale * 0.85))),
    g: Math.round(Math.min(255, Math.max(0, g * scale * 0.85))),
    b: Math.round(Math.min(255, Math.max(0, b * scale * 0.85))),
  };
};

const sampleCanvas = (source, width, height) => {
  const size = 80;
  const w = width || source.width || size;
  const h = height || source.height || size;
  if (!w || !h) return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, w, h, 0, 0, size, size);
  return samplePixels(ctx.getImageData(0, 0, size, size).data, size);
};

const sameImageUrl = (left, right) => {
  if (!left || !right) return false;
  if (left === right) return true;
  try {
    const a = new URL(left, window.location.href);
    const b = new URL(right, window.location.href);
    return `${a.origin}${a.pathname}` === `${b.origin}${b.pathname}`;
  } catch {
    return false;
  }
};

const findDocumentImage = (key, readyOnly) => {
  if (typeof document === 'undefined') return null;
  const images = document.images;
  for (let i = 0; i < images.length; i += 1) {
    const img = images[i];
    if (!img) continue;
    if (!sameImageUrl(img.currentSrc, key) && !sameImageUrl(img.src, key)) continue;
    if (readyOnly && (!img.complete || !img.naturalWidth)) continue;
    return img;
  }
  return null;
};

const sampleLoadedImage = async (img) => {
  try {
    const color = sampleCanvas(img, img.naturalWidth, img.naturalHeight);
    if (color) return color;
  } catch {
    /* tainted canvas */
  }
  if (typeof createImageBitmap !== 'function') return null;
  try {
    const bmp = await createImageBitmap(img, {
      resizeWidth: 80,
      resizeHeight: 80,
      resizeQuality: 'low',
    });
    const color = sampleCanvas(bmp, bmp.width, bmp.height);
    bmp.close();
    return color;
  } catch {
    return null;
  }
};

const sampleBlob = async (blob) => {
  if (!blob) return null;
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob, {
        resizeWidth: 80,
        resizeHeight: 80,
        resizeQuality: 'low',
      });
      const color = sampleCanvas(bmp, bmp.width, bmp.height);
      bmp.close();
      if (color) return color;
    } catch {
      /* fallback below */
    }
  }
  const href = URL.createObjectURL(blob);
  try {
    return await sampleViaImage(href);
  } finally {
    URL.revokeObjectURL(href);
  }
};

const sampleViaImage = (key) => new Promise((resolve) => {
  const img = new Image();
  img.referrerPolicy = 'no-referrer';
  img.decoding = 'async';
  try {
    const url = new URL(key, window.location.origin);
    if (url.origin !== window.location.origin && !key.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
  } catch {
    img.crossOrigin = 'anonymous';
  }
  img.onload = () => {
    try {
      resolve(sampleCanvas(img, img.naturalWidth, img.naturalHeight));
    } catch {
      resolve(null);
    }
  };
  img.onerror = () => resolve(null);
  img.src = key;
});

const waitFrames = () => new Promise((resolve) => {
  if (typeof requestAnimationFrame !== 'function') {
    resolve();
    return;
  }
  requestAnimationFrame(() => requestAnimationFrame(resolve));
});

const waitForLoadedImage = (key, ms) => {
  const ready = findDocumentImage(key, true);
  if (ready) return Promise.resolve(ready);
  if (typeof document === 'undefined' || !findDocumentImage(key, false)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    let done = false;
    let timer = 0;
    const onLoad = (event) => {
      const el = event.target;
      if (!el || el.tagName !== 'IMG') return;
      if (sameImageUrl(el.currentSrc, key) || sameImageUrl(el.src, key)) finish(el);
    };
    const finish = (img) => {
      if (done) return;
      done = true;
      document.removeEventListener('load', onLoad, true);
      window.clearTimeout(timer);
      resolve(img || null);
    };
    document.addEventListener('load', onLoad, true);
    timer = window.setTimeout(() => finish(findDocumentImage(key, true)), ms);
  });
};

const sampleFromDom = async (key) => {
  let img = findDocumentImage(key, true);
  if (!img) {
    await waitFrames();
    img = findDocumentImage(key, true);
  }
  if (!img) img = await waitForLoadedImage(key, 400);
  if (!img) return null;
  return sampleLoadedImage(img);
};

const sampleFromFetch = async (key) => {
  const res = await fetch(key, {
    mode: 'cors',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!res.ok) return null;
  return sampleBlob(await res.blob());
};

const extractDominantColor = async (key) => {
  try {
    const fromDom = await sampleFromDom(key);
    if (fromDom) return fromDom;
  } catch {
    /* tainted / decode */
  }
  try {
    const fromFetch = await sampleFromFetch(key);
    if (fromFetch) return fromFetch;
  } catch {
    /* CORS / network */
  }
  return sampleViaImage(key);
};

/**
 * Extract dominant color from image using Canvas API
 * Samples center region, excludes very dark/light pixels for accuracy
 * @param {string} imageUrl - Image src URL
 * @returns {Promise<{ r: number, g: number, b: number }>}
 */
export const getDominantColor = (imageUrl) => {
  hydrateStore();
  const key = colorImageKey(imageUrl);
  if (!key) return Promise.resolve(null);
  if (colorMemory.has(key)) return Promise.resolve(colorMemory.get(key));
  const pending = inflight.get(key);
  if (pending) return pending;
  const job = extractDominantColor(key)
    .then((color) => (color ? rememberColor(key, color) : null))
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, job);
  return job;
};
