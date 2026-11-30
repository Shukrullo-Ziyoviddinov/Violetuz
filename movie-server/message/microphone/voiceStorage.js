'use strict';

const { PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { getR2Client } = require('../../services/r2Service');
const { R2_BUCKET_NAME } = require('../../config/env');
const { createHttpError } = require('../../utils/errors');

const objectParams = (id) => {
  const bucket = String(process.env.R2_CHAT_VOICE_BUCKET || '').trim();
  if (!bucket || bucket === R2_BUCKET_NAME) {
    throw createHttpError(503, 'Ovozli xabar ombori sozlanmagan');
  }
  return { Bucket: bucket, Key: `chatVoice/${id}.mp3` };
};

const saveVoice = (id, buffer) => getR2Client().send(new PutObjectCommand({
  ...objectParams(id),
  Body: buffer,
  ContentType: 'audio/mpeg',
}));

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
