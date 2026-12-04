'use strict';

const { hostAllowed } = require('./ssrf');
const { hostOf } = require('./parse');

const FETCH_MS = 4000;
const BODY_MAX = 400_000;
const REDIRECT_MAX = 3;
const ATTR = String.raw`(?:content|value)\s*=\s*["']([^"']+)["']`;

const metaOf = (html, keys) => {
  const blob = String(html || '');
  for (const key of keys) {
    const property = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const patterns = [
      new RegExp(`<meta[^>]+(?:property|name)\\s*=\\s*["']${property}["'][^>]+${ATTR}`, 'i'),
      new RegExp(`<meta[^>]+${ATTR}[^>]+(?:property|name)\\s*=\\s*["']${property}["']`, 'i'),
    ];
    for (const pattern of patterns) {
      const hit = blob.match(pattern);
      const value = String(hit?.[1] || '').trim();
      if (value) return value.slice(0, 300);
    }
  }
  return '';
};

const titleOf = (html) => {
  const hit = String(html || '').match(/<title[^>]*>([^<]{1,180})<\/title>/i);
  return String(hit?.[1] || '').replace(/\s+/g, ' ').trim().slice(0, 180);
};

const absUrl = (base, value) => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    return new URL(raw, base).href.slice(0, 500);
  } catch {
    return '';
  }
};

const parseHtml = (url, html) => {
  const title = metaOf(html, ['og:title', 'twitter:title']) || titleOf(html);
  const image = absUrl(url, metaOf(html, ['og:image', 'og:image:url', 'twitter:image']));
  const site = metaOf(html, ['og:site_name']) || hostOf(url);
  return {
    url,
    kind: 'link',
    title: title.slice(0, 180),
    site: String(site || hostOf(url)).slice(0, 80),
    image,
    path: '',
  };
};

const readBody = async (response) => {
  const length = Number(response.headers.get('content-length'));
  if (Number.isFinite(length) && length > BODY_MAX) return '';
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > BODY_MAX) return buffer.subarray(0, BODY_MAX).toString('utf8');
  return buffer.toString('utf8');
};

const safeFetch = async (url, hops = 0) => {
  if (hops > REDIRECT_MAX) return null;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  const ok = await hostAllowed(parsed.hostname);
  if (!ok) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_MS);
  try {
    const response = await fetch(parsed.href, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        Accept: 'text/html,image/*,*/*;q=0.8',
        'User-Agent': 'VioletChatPreview/1.0',
      },
    });
    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      const next = absUrl(parsed.href, location);
      if (!next) return null;
      return safeFetch(next, hops + 1);
    }
    if (!response.ok) return null;
    return { response, url: parsed.href };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

const fetchPreview = async (url) => {
  const hit = await safeFetch(url);
  if (!hit) {
    return {
      url,
      kind: 'link',
      title: '',
      site: hostOf(url),
      image: '',
      path: '',
    };
  }
  const type = String(hit.response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (type.startsWith('image/')) {
    return {
      url: hit.url,
      kind: 'image',
      title: '',
      site: hostOf(hit.url),
      image: hit.url,
      path: '',
    };
  }
  if (!type.includes('html') && type && type !== 'application/xhtml+xml') {
    return {
      url: hit.url,
      kind: 'link',
      title: '',
      site: hostOf(hit.url),
      image: '',
      path: '',
    };
  }
  const html = await readBody(hit.response);
  if (!html) {
    return {
      url: hit.url,
      kind: 'link',
      title: '',
      site: hostOf(hit.url),
      image: '',
      path: '',
    };
  }
  return parseHtml(hit.url, html);
};

module.exports = {
  fetchPreview,
  parseHtml,
};
