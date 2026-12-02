'use strict';

const r2Service = require('../services/r2Service');
const { R2_PUBLIC_URL } = require('../config/env');
const { badRequest } = require('../utils/errors');

const CLIP_MAX = 10;

const clipKey = (url, base) => {
  if (!base || !url.startsWith(`${base}/`) || url.includes('?') || url.includes('#')) return '';
  try {
    const key = decodeURIComponent(url.slice(base.length + 1));
    if (!key.startsWith('chatClips/') || key.includes('..') || key.includes('\\') || key.includes('//')) return '';
    return key;
  } catch {
    return '';
  }
};

const clipsOf = (raw) => {
  if (raw == null || raw === false) return null;
  if (!Array.isArray(raw)) throw badRequest('Video noto‘g‘ri');
  if (!raw.length) return null;
  if (raw.length > CLIP_MAX) throw badRequest('Videolar juda ko‘p');
  const base = String(R2_PUBLIC_URL || '').replace(/\/+$/, '');
  const clips = raw.map((item) => {
    const url = String(item?.url || '').trim();
    const poster = String(item?.poster || '').trim();
    const videoKey = clipKey(url, base);
    const posterKey = clipKey(poster, base);
    if (!videoKey || !/\.(mp4|webm|mov)$/i.test(videoKey)) throw badRequest('Video manzili noto‘g‘ri');
    if (!posterKey || !/\.jpe?g$/i.test(posterKey)) throw badRequest('Video manzili noto‘g‘ri');
    const width = Math.round(Number(item?.width));
    const height = Math.round(Number(item?.height));
    const duration = Number(item?.duration) || 0;
    if (!Number.isFinite(width) || width < 2 || width > 8000) throw badRequest('Video o‘lchami noto‘g‘ri');
    if (!Number.isFinite(height) || height < 2 || height > 8000) throw badRequest('Video o‘lchami noto‘g‘ri');
    if (!Number.isFinite(duration) || duration < 0 || duration > 7200) throw badRequest('Video noto‘g‘ri');
    return {
      url,
      poster,
      width,
      height,
      duration: Math.round(duration * 10) / 10,
    };
  });
  const wide = clips[0].width > clips[0].height;
  if (clips.some((item) => (item.width > item.height) !== wide)) {
    throw badRequest('Video o‘lchami noto‘g‘ri');
  }
  return clips;
};

const dropClipFile = async (url) => {
  const key = r2Service.resolveObjectKey(url);
  if (!key || !key.startsWith('chatClips/')) return;
  try {
    await r2Service.deleteObject(key);
  } catch {
    /* Xabar baribir yo‘qoladi. */
  }
};

const dropStoredClips = async (clips) => {
  const list = Array.isArray(clips) ? clips : [];
  await Promise.all(list.flatMap((item) => [dropClipFile(item?.url), dropClipFile(item?.poster)]));
};

const clipList = (row) => (Array.isArray(row?.clips) ? row.clips : [])
  .map((item) => ({
    url: String(item?.url || '').trim(),
    poster: String(item?.poster || '').trim(),
    width: Math.round(Number(item?.width) || 0),
    height: Math.round(Number(item?.height) || 0),
    duration: Number(item?.duration) || 0,
  }))
  .filter((item) => item.url && item.poster);

module.exports = {
  clipsOf,
  dropStoredClips,
  clipList,
};
