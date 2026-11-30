'use strict';

const { PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { getR2Client, isR2Configured } = require('../../services/r2Service');
const { R2_BUCKET_NAME } = require('../../config/env');
const { createHttpError } = require('../../utils/errors');

const objectParams = (id) => {
  const bucket = String(process.env.R2_CHAT_VOICE_BUCKET || '').trim();
  if (!bucket || bucket === R2_BUCKET_NAME || !isR2Configured()) {
    throw createHttpError(503, 'Ovozli xabar ombori sozlanmagan', { code: 'VOICE_BUCKET_CONFIG' });
  }
  return { Bucket: bucket, Key: `chatVoice/${id}.mp3` };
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

const dropVoice = async (id) => {
  try {
    await getR2Client().send(new DeleteObjectCommand(objectParams(id)));
  } catch (error) {
    console.warn('Failed to remove chat voice', id, error.name);
  }
};

module.exports = { saveVoice, readVoice, dropVoice };
