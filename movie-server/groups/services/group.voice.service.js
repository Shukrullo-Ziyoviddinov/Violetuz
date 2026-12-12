const { createHash } = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const Group = require('../models/Group.model');
const GroupMessage = require('../models/GroupMessage.model');
const { assertMember, assertViewer, toClientMessage, attachSenders, loadReply } = require('./group.messages.service');
const { publishGroupMessage } = require('../live');
const { badRequest, notFound, createHttpError } = require('../../utils/errors');
const { assertCanWrite, assertCanSendMedia } = require('./group.writeBan');
const { inspectVoice, encodeVoice } = require('../../message/microphone/voiceAudio');
const {
  saveVoice,
  savePublicVoice,
  readVoice,
  readPublicVoice,
  dropStoredVoice,
  isMissingObject,
  voiceObjectKeyFromUrl,
  publicVoiceKey,
} = require('../../message/microphone/voiceStorage');

const DRAFT_RE = /^[a-f0-9-]{36}$/i;
const USER_ID_RE = /^[a-f0-9]{24}$/i;

const sendGroupVoice = async (userId, groupId, draftId, body, replyRaw) => {
  const { me, groupId: id, members, group } = await assertMember(userId, groupId);
  assertCanWrite(group, me);
  assertCanSendMedia(group, me);
  const draft = String(draftId || '').trim();
  if (!DRAFT_RE.test(draft)) throw badRequest('Xabar manzili xato');
  if (!Buffer.isBuffer(body)) throw badRequest('Ovoz formati xato');

  const duration = inspectVoice(body);
  const hashId = createHash('sha256')
    .update(`${me}:${id}:${draft}:`)
    .update(body)
    .digest('hex')
    .slice(0, 24);

  const existing = await GroupMessage.findById(hashId).lean();
  if (existing) return attachSenders(toClientMessage(existing, me));
  const replyTo = await loadReply(id, { id: replyRaw });

  const audio = await encodeVoice(body).catch((cause) => {
    const error = createHttpError(503, 'Server ovozni tayyorlay olmadi', { code: 'VOICE_ENCODER_FAILED' });
    error.cause = cause;
    throw error;
  });

  let voiceUrl = '';
  try {
    voiceUrl = await savePublicVoice(hashId, audio);
  } catch {
    await saveVoice(hashId, audio);
  }

  if (!(await Group.exists({ _id: id }))) {
    try {
      await dropStoredVoice({ url: voiceUrl, duration }, hashId);
    } catch (_err) {
      /* Guruh o‘chirilgan. */
    }
    throw notFound('Guruh topilmadi');
  }

  let row;
  try {
    row = await GroupMessage.create({
      _id: hashId,
      groupId: id,
      senderId: me,
      voice: { duration, ...(voiceUrl ? { url: voiceUrl } : {}) },
      ...(replyTo ? { replyTo } : {}),
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    row = await GroupMessage.findById(hashId).lean();
    if (!row) throw error;
    return attachSenders(toClientMessage(row));
  }

  await Group.updateOne({ _id: id }, { $set: { updatedAt: new Date() } });
  const item = await attachSenders(toClientMessage(row, ''));
  if (item) {
    try {
      publishGroupMessage(members, item);
    } catch (_err) {
      /* Saqlangan ovoz qoladi. */
    }
  }
  return item;
};

const readGroupVoice = async (userId, groupId, messageId, rangeHeader, res) => {
  const { groupId: gid } = await assertViewer(userId, groupId);
  const id = String(messageId || '').trim().toLowerCase();
  if (!USER_ID_RE.test(id)) throw notFound('Ovozli xabar topilmadi');
  const row = await GroupMessage.findOne({
    _id: id,
    groupId: gid,
    'voice.duration': { $gt: 0 },
  }).select('voice').lean();
  if (!row) throw notFound('Ovozli xabar topilmadi');

  const range = rangeHeader;
  if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) {
    res.sendStatus(416);
    return null;
  }

  const publicKey = voiceObjectKeyFromUrl(row.voice?.url) || publicVoiceKey(id);
  const privateOn = Boolean(String(process.env.R2_CHAT_VOICE_BUCKET || '').trim());
  let audio;
  try {
    audio = privateOn ? await readVoice(id, range) : await readPublicVoice(publicKey, range);
  } catch (error) {
    if (error.$metadata?.httpStatusCode === 416) {
      res.sendStatus(416);
      return null;
    }
    if (!privateOn) {
      if (isMissingObject(error)) throw notFound('Ovozli xabar topilmadi');
      throw error;
    }
    if (!isMissingObject(error) && error?.code !== 'VOICE_BUCKET_CONFIG' && error?.status !== 503) throw error;
    try {
      audio = await readPublicVoice(publicKey, range);
    } catch (next) {
      if (next.$metadata?.httpStatusCode === 416) {
        res.sendStatus(416);
        return null;
      }
      if (isMissingObject(next)) throw notFound('Ovozli xabar topilmadi');
      throw next;
    }
  }
  return audio;
};

const pipeGroupVoice = async (audio, req, res) => {
  res.status(audio.ContentRange ? 206 : 200);
  res.set({ 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, no-store', 'Accept-Ranges': 'bytes' });
  if (audio.ContentLength != null) res.set('Content-Length', String(audio.ContentLength));
  if (audio.ContentRange) res.set('Content-Range', audio.ContentRange);
  if (req.method === 'HEAD') {
    audio.Body.destroy();
    return res.end();
  }
  try {
    await pipeline(audio.Body, res);
  } catch (error) {
    if (!res.destroyed) throw error;
  }
};

module.exports = {
  sendGroupVoice,
  readGroupVoice,
  pipeGroupVoice,
};
