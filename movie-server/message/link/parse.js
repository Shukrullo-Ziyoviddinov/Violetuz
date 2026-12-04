'use strict';

const LINK_RE = /https?:\/\/[^\s<>"'`]+/gi;
const IMAGE_RE = /\.(png|jpe?g|gif|webp|avif)(\?|#|$)/i;
const TRAIL_RE = /[),.;!?]+$/;

const cleanUrl = (value) => String(value || '').trim().replace(TRAIL_RE, '').slice(0, 500);

const firstUrl = (text) => {
  const match = String(text || '').match(LINK_RE);
  if (!match?.length) return '';
  const url = cleanUrl(match[0]);
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (!parsed.hostname) return '';
    return parsed.href.slice(0, 500);
  } catch {
    return '';
  }
};

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
};

const originHost = (value) => {
  try {
    return new URL(value).host;
  } catch {
    return '';
  }
};

const appPathOf = (url, origins = []) => {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return '';
  }
  const hosts = (Array.isArray(origins) ? origins : [])
    .map(originHost)
    .filter(Boolean);
  if (!hosts.includes(parsed.host)) return '';
  const path = `${parsed.pathname || '/'}${parsed.search || ''}`.slice(0, 300);
  if (path === '/' || path === '') return '';
  return path;
};

const inspectLink = (text, options = {}) => {
  const url = firstUrl(text);
  if (!url) return null;
  const path = appPathOf(url, options.origins);
  if (path) {
    return {
      url,
      kind: 'app',
      path,
      site: 'Violet',
      title: '',
      image: '',
    };
  }
  if (IMAGE_RE.test(url)) {
    return {
      url,
      kind: 'image',
      path: '',
      site: hostOf(url),
      title: '',
      image: url,
    };
  }
  return {
    url,
    kind: 'link',
    path: '',
    site: hostOf(url),
    title: '',
    image: '',
  };
};

const toClientLink = (value) => {
  const url = String(value?.url || '').trim().slice(0, 500);
  if (!url) return null;
  const kind = value.kind === 'image' || value.kind === 'app' ? value.kind : 'link';
  return {
    url,
    kind,
    title: String(value.title || '').trim().slice(0, 180),
    site: String(value.site || '').trim().slice(0, 80),
    image: String(value.image || '').trim().slice(0, 500),
    path: String(value.path || '').trim().slice(0, 300),
  };
};

module.exports = {
  firstUrl,
  hostOf,
  inspectLink,
  toClientLink,
};
