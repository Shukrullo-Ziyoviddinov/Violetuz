'use strict';

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { execFile } = require('node:child_process');
const { GetObjectCommand, PutObjectCommand } = require('@aws-sdk/client-s3');

const FFMPEG_TIMEOUT_MS = 90_000;
const PROBE_RANGE = 'bytes=0-65535';
const OBJECT_CACHE_CONTROL = 'public, max-age=31536000, immutable';
const inFlightKeys = new Set();

const runFfmpegFaststart = (inputPath, outputPath) =>
  new Promise((resolve, reject) => {
    execFile(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        inputPath,
        '-c',
        'copy',
        '-movflags',
        '+faststart',
        outputPath,
      ],
      { timeout: FFMPEG_TIMEOUT_MS },
      (err) => {
        if (err) return reject(err);
        return resolve();
      }
    );
  });

/**
 * Scans top-level MP4 boxes to check whether `moov` appears before `mdat`.
 * Returns true if `moov` is already before `mdat`, false if `mdat` comes first
 * or `moov` was not seen within the buffer.
 * @param {Buffer} buf
 * @returns {boolean}
 */
const hasFaststartPrefix = (buf) => {
  if (!Buffer.isBuffer(buf) || buf.length < 8) return false;
  let offset = 0;
  let seenMoov = false;
  while (offset + 8 <= buf.length) {
    let size = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    let header = 8;
    if (size === 1) {
      if (offset + 16 > buf.length) break;
      const hi = buf.readUInt32BE(offset + 8);
      const lo = buf.readUInt32BE(offset + 12);
      size = hi * 4294967296 + lo;
      header = 16;
    } else if (size === 0) {
      if (type === 'moov') return true;
      break;
    }
    if (size < header) break;
    if (type === 'moov') {
      seenMoov = true;
      return true;
    }
    if (type === 'mdat') {
      return seenMoov;
    }
    offset += size;
  }
  return seenMoov;
};

/**
 * Ensures an MP4 Buffer has `moov` before `mdat` using `ffmpeg -c copy -movflags +faststart`.
 * Falls back to the original buffer if already faststart or if ffmpeg fails.
 * @param {Buffer} buffer
 * @returns {Promise<Buffer>}
 */
const faststartBuffer = async (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 16) return buffer;
  if (hasFaststartPrefix(buffer)) return buffer;

  const id = randomUUID();
  const inPath = path.join(os.tmpdir(), `fs-in-${id}.mp4`);
  const outPath = path.join(os.tmpdir(), `fs-out-${id}.mp4`);
  try {
    await fs.writeFile(inPath, buffer);
    await runFfmpegFaststart(inPath, outPath);
    const out = await fs.readFile(outPath);
    return out.length > 0 ? out : buffer;
  } catch {
    return buffer;
  } finally {
    await Promise.all([
      fs.unlink(inPath).catch(() => {}),
      fs.unlink(outPath).catch(() => {}),
    ]);
  }
};

const streamToBuffer = async (body) => {
  if (!body) return Buffer.alloc(0);
  if (Buffer.isBuffer(body)) return body;
  const chunks = [];
  for await (const chunk of body) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
};

const ensureKeyFaststart = async (key) => {
  if (!key || inFlightKeys.has(key)) return;
  const r2Service = require('../services/r2Service');
  const { R2_BUCKET_NAME } = require('../config/env');
  if (!r2Service.isR2Configured()) return;

  inFlightKeys.add(key);
  const id = randomUUID();
  const inPath = path.join(os.tmpdir(), `r2-in-${id}.mp4`);
  const outPath = path.join(os.tmpdir(), `r2-out-${id}.mp4`);
  try {
    const client = r2Service.getR2Client();
    const headRes = await client.send(
      new GetObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: key,
        Range: PROBE_RANGE,
      })
    );
    const headBuf = await streamToBuffer(headRes.Body);
    if (hasFaststartPrefix(headBuf)) return;

    const fullRes = await client.send(
      new GetObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: key,
      })
    );
    const fullBuf = await streamToBuffer(fullRes.Body);
    if (fullBuf.length < 16 || hasFaststartPrefix(fullBuf)) return;

    await fs.writeFile(inPath, fullBuf);
    await runFfmpegFaststart(inPath, outPath);
    const fastBuf = await fs.readFile(outPath);
    if (!fastBuf.length) return;

    await client.send(
      new PutObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: key,
        Body: fastBuf,
        ContentType: fullRes.ContentType || 'video/mp4',
        CacheControl: OBJECT_CACHE_CONTROL,
      })
    );
  } catch {
    /* non-fatal background optimization */
  } finally {
    inFlightKeys.delete(key);
    await Promise.all([
      fs.unlink(inPath).catch(() => {}),
      fs.unlink(outPath).catch(() => {}),
    ]);
  }
};

const collectUrls = (input) => {
  if (!input) return [];
  if (typeof input === 'string') return [input];
  if (Array.isArray(input)) return input.flatMap(collectUrls);
  if (typeof input === 'object') return Object.values(input).flatMap(collectUrls);
  return [];
};

/**
 * Schedules non-blocking R2 MP4 faststart conversion for any R2 `.mp4` URLs in `input`.
 * @param {string|object|Array} input
 */
const scheduleR2Faststart = (input) => {
  const r2Service = require('../services/r2Service');
  if (!r2Service.isR2Configured()) return;
  const urls = collectUrls(input);
  for (const raw of urls) {
    const key = r2Service.resolveObjectKey(raw);
    if (!key || !key.toLowerCase().endsWith('.mp4')) continue;
    setImmediate(() => {
      ensureKeyFaststart(key);
    });
  }
};

module.exports = {
  hasFaststartPrefix,
  faststartBuffer,
  ensureKeyFaststart,
  scheduleR2Faststart,
};
