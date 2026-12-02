'use strict';

const { PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { getR2Client, isR2Configured, putObject, deleteObject, resolveObjectKey } = require('../../services/r2Service');
const { R2_BUCKET_NAME } = require('../../config/env');
const { createHttpError } = require('../../utils/errors');

const publicVoiceKey = (id) => `chatVoice/${String(id || '').trim()}.mp3`;

const objectParams = (id) => {
  const bucket = String(process.env.R2_CHAT_VOICE_BUCKET || '').trim();
  if (!bucket || !isR2Configured()) {
    throw createHttpError(503, 'Ovozli xabar ombori sozlanmagan', { code: 'VOICE_BUCKET_CONFIG' });
  }
  return { Bucket: bucket, Key: publicVoiceKey(id) };
};

const isMissingObject = (error) => error?.name === 'NoSuchKey' || error?.$metadata?.httpStatusCode === 404;

const savePublicVoice = async (id, buffer) => {
  const { publicUrl } = await putObject({
    key: publicVoiceKey(id),
    body: buffer,
    contentType: 'audio/mpeg',
  });
  return publicUrl;
};

const saveVoice = async (id, buffer) => {
  const params = objectParams(id);
  try {
    await getR2Client().send(new PutObjectCommand({
      ...params,
      Body: buffer,
      ContentType: 'audio/mpeg',
    }));
  } catch (cause) {
    const status = cause.$metadata?.httpStatusCode;
    const code = status === 404 || cause.name === 'NoSuchBucket' ? 'VOICE_BUCKET_MISSING'
      : status === 401 || status === 403 ? 'VOICE_BUCKET_ACCESS'
      : 'VOICE_STORAGE_FAILED';
    const error = createHttpError(502, 'Ovozli xabar R2 omboriga yozilmadi', { code });
    error.cause = cause;
    throw error;
  }
};

const readVoice = (id, range) => getR2Client().send(new GetObjectCommand({
  ...objectParams(id),
  ...(range ? { Range: range } : {}),
}));

const readPublicVoice = (key, range) => getR2Client().send(new GetObjectCommand({
  Bucket: R2_BUCKET_NAME,
  Key: String(key || '').replace(/^\/+/, ''),
  ...(range ? { Range: range } : {}),
}));

const dropVoice = async (id) => {
  try {
    await getR2Client().send(new DeleteObjectCommand(objectParams(id)));
  } catch (error) {
    console.warn('Failed to remove chat voice', id, error.name);
  }
};

const dropStoredVoice = async (voice, id) => {
  const key = resolveObjectKey(voice?.url);
  if (key && key === publicVoiceKey(id)) {
    try {
      await deleteObject(key);
    } catch {
      /* Xabar baribir yo‘qoladi. */
    }
  }
  try {
    await dropVoice(id);
  } catch {
    /* Yopiq bucket bo‘lmasa yangi ovozlar ochiq CDN da. */
  }
};

const voiceObjectKeyFromUrl = (url) => {
  const key = resolveObjectKey(url);
  return key && key.startsWith('chatVoice/') && /\.mp3$/i.test(key) ? key : '';
};

module.exports = {
  saveVoice,
  savePublicVoice,
  readVoice,
  readPublicVoice,
  dropVoice,
  dropStoredVoice,
  isMissingObject,
  voiceObjectKeyFromUrl,
  publicVoiceKey,
};
