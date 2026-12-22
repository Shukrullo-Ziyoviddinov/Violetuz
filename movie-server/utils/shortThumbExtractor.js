'use strict';

const { execFile } = require('node:child_process');
const r2Service = require('../services/r2Service');

const FFMPEG_TIMEOUT_MS = 20_000;

const runFfmpeg = (args) =>
  new Promise((resolve, reject) => {
    execFile(
      'ffmpeg',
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
 * Extracts a single .webp poster frame from a video URL via ffmpeg.
 * @param {string} videoUrl
 * @returns {Promise<Buffer>}
 */
const extractWebpFrameBuffer = async (videoUrl) => {
  const url = String(videoUrl || '').trim();
  if (!url) throw new Error('videoUrl is required');

  const seekSeconds = ['1.2', '0'];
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
        url,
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
 * Extracts a .webp frame from videoUrl and uploads it to R2 img/ with immutable cache.
 * @param {string} videoUrl
 * @returns {Promise<string>} R2 public URL
 */
const extractAndUploadThumb = async (videoUrl) => {
  const buffer = await extractWebpFrameBuffer(videoUrl);
  const key = r2Service.buildObjectKey(r2Service.R2_FOLDERS.img, 'short-thumb.webp');
  await r2Service.putObject({
    key,
    body: buffer,
    contentType: 'image/webp',
  });
  return r2Service.getPublicUrl(key);
};

/**
 * Populates missing localized thumbImg.{uz,ru} from video.{uz,ru}.
 * Reuses the same URL if video.uz === video.ru.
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
