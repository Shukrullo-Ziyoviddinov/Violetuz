'use strict';

const { execFile } = require('node:child_process');
const { badRequest } = require('../../utils/errors');

const MAX_SECONDS = 60;
const MAX_BYTES = 44 + 48000 * 2 * MAX_SECONDS;

// The recorder emits mono, 16-bit PCM with a fixed 44-byte WAV header.
const inspectVoice = (body) => {
  if (!Buffer.isBuffer(body) || body.length < 46 || body.length > MAX_BYTES ||
      body.toString('ascii', 0, 4) !== 'RIFF' || body.toString('ascii', 8, 16) !== 'WAVEfmt ' ||
      body.toString('ascii', 36, 40) !== 'data') throw badRequest('Ovoz formati xato');
  const rate = body.readUInt32LE(24);
  const bytes = body.readUInt32LE(40);
  const duration = bytes / (rate * 2);
  if (body.readUInt32LE(4) !== body.length - 8 || body.readUInt32LE(16) !== 16 ||
      body.readUInt16LE(20) !== 1 || body.readUInt16LE(22) !== 1 ||
      rate < 8000 || rate > 48000 || body.readUInt32LE(28) !== rate * 2 ||
      body.readUInt16LE(32) !== 2 || body.readUInt16LE(34) !== 16 ||
      bytes !== body.length - 44 || bytes % 2 || duration < 0.25 || duration > MAX_SECONDS) {
    throw badRequest('Ovoz uzunligi yoki formati xato');
  }
  return duration;
};

const encodeVoice = (wav) => new Promise((resolve, reject) => {
  const child = execFile(process.env.FFMPEG_PATH || 'ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-f', 'wav', '-i', 'pipe:0',
    '-c:a', 'libmp3lame', '-b:a', '96k', '-f', 'mp3', 'pipe:1',
  ], { encoding: 'buffer', timeout: 15000, maxBuffer: 1024 * 1024, windowsHide: true },
  (error, output) => error ? reject(error) : resolve(output));
  child.stdin.on('error', () => {});
  child.stdin.end(wav);
});

module.exports = { MAX_BYTES, inspectVoice, encodeVoice };
