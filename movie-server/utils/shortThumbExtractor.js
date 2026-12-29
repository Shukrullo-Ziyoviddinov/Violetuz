'use strict';

const { execFile } = require('node:child_process');
const r2Service = require('../services/r2Service');

const FFMPEG_TIMEOUT_MS = 20_000;

let cachedFfmpegBin = null;
const resolveFfmpegBin = () => {
  if (cachedFfmpegBin) return cachedFfmpegBin;
  if (process.env.FFMPEG_PATH) {
    cachedFfmpegBin = process.env.FFMPEG_PATH;
    return cachedFfmpegBin;
  }
  try {
    const staticBin = require('ffmpeg-static');
    if (staticBin && typeof staticBin === 'string') {
      cachedFfmpegBin = staticBin;
      return cachedFfmpegBin;
    }
  } catch {
    /* fallback to system ffmpeg on PATH */
  }
  cachedFfmpegBin = 'ffmpeg';
  return cachedFfmpegBin;
};

const runFfmpeg = (args) =>
  new Promise((resolve, reject) => {
    execFile(
      resolveFfmpegBin(),
      args,
      { encoding: 'buffer', maxBuffer: 5 * 1024 * 1024, timeout: FFMPEG_TIMEOUT_MS },
      (err, stdout) => {
        if (err) return reject(err);
        if (!stdout || !stdout.length) return reject(new Error('Empty ffmpeg output'));
        return resolve(stdout);
      }
    );
  });

/**
 * Extracts a single .webp poster frame from the very start (-ss 0) of a video via ffmpeg.
 * @param {string} videoSource — R2/HTTP URL or local file path
 * @returns {Promise<Buffer>}
 */
const extractWebpFrameBuffer = async (videoSource) => {
  const src = String(videoSource || '').trim();
  if (!src) throw new Error('videoSource is required');

  const seekSeconds = ['0', '0.1'];
  let lastErr;
  for (const ss of seekSeconds) {
    try {
      return await runFfmpeg([
        '-hide_banner',
        '-loglevel',
        'error',
        '-ss',
        ss,
        '-i',
        src,
        '-vframes',
        '1',
        '-vf',
        'scale=480:-2',
        '-f',
        'image2',
        '-c:v',
        'libwebp',
        '-q:v',
        '80',
        'pipe:1',
      ]);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Failed to extract frame');
};

/**
 * Extracts a start-frame .webp from videoSource and uploads it to R2 shortsVideokader/
 * with immutable CDN Cache-Control so browsers fetch directly from R2 CDN.
 * @param {string} videoSource
 * @returns {Promise<string>} R2 public CDN URL
 */
const extractAndUploadThumb = async (videoSource) => {
  const buffer = await extractWebpFrameBuffer(videoSource);
  const key = r2Service.buildObjectKey(r2Service.R2_FOLDERS.shortsVideokader, 'short-thumb.webp');
  await r2Service.putObject({
    key,
    body: buffer,
    contentType: 'image/webp',
  });
  return r2Service.getPublicUrl(key);
};

/**
 * Populates missing localized thumbImg.{uz,ru} from video.{uz,ru}.
 * Reuses the same R2 CDN URL if video.uz === video.ru.
 * Never throws on extraction failure so short creation is not blocked.
 *
 * @param {{ uz?: string, ru?: string }} video
 * @param {{ uz?: string, ru?: string }} [existingThumb]
 * @returns {Promise<{ uz: string, ru: string }>}
 */
const resolveLocalizedThumbImg = async (video = {}, existingThumb = {}) => {
  const out = {
    uz: String(existingThumb?.uz || '').trim(),
    ru: String(existingThumb?.ru || '').trim(),
  };

  if (!r2Service.isR2Configured()) return out;

  const videoUz = String(video?.uz || '').trim();
  const videoRu = String(video?.ru || '').trim();
  const uploadedByVideo = new Map();

  const ensureFor = async (videoUrl) => {
    if (!videoUrl) return '';
    if (uploadedByVideo.has(videoUrl)) return uploadedByVideo.get(videoUrl);
    try {
      const publicUrl = await extractAndUploadThumb(videoUrl);
      uploadedByVideo.set(videoUrl, publicUrl);
      return publicUrl;
    } catch {
      return '';
    }
  };

  if (!out.uz && videoUz) {
    out.uz = await ensureFor(videoUz);
  }
  if (!out.ru && videoRu) {
    out.ru = videoRu === videoUz && out.uz ? out.uz : await ensureFor(videoRu);
  }

  return out;
};

module.exports = {
  extractWebpFrameBuffer,
  extractAndUploadThumb,
  resolveLocalizedThumbImg,
};
