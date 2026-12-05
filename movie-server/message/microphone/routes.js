'use strict';

const { Router, raw } = require('express');
const { rateLimit } = require('express-rate-limit');
const { createHash } = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const asyncHandler = require('../../middleware/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const { badRequest, notFound, createHttpError } = require('../../utils/errors');
const { ChatMessage } = require('../models');
const { ensureConversation, isUserId, isPeerId, loadPeer, toClientMessage } = require('../thread');
const { isEitherBlocked } = require('../block');
const { loadReply } = require('../send');
const { publishChatMessage, toLiveMessage } = require('../live');
const { MAX_BYTES, inspectVoice, encodeVoice } = require('./voiceAudio');
const { saveVoice, savePublicVoice, readVoice, readPublicVoice, isMissingObject, voiceObjectKeyFromUrl, publicVoiceKey } = require('./voiceStorage');

const router = Router();
const limitVoiceUploads = rateLimit({
  windowMs: 60_000,
  limit: 15,
  keyGenerator: (req) => String(req.authUser._id),
  message: { success: false, message: 'Juda ko‘p so‘rov. Bir daqiqadan keyin urinib ko‘ring.' },
});

router.post('/with/:userId/voice/:draftId', limitVoiceUploads, raw({ type: 'audio/wav', limit: MAX_BYTES, inflate: false }), asyncHandler(async (req, res) => {
  const me = String(req.authUser._id);
  const peer = req.params.userId.toLowerCase();
  const draft = req.params.draftId;
  if (!isPeerId(peer) || me === peer || !/^[a-f0-9-]{36}$/i.test(draft)) throw badRequest('Xabar manzili xato');
  const duration = inspectVoice(req.body);
  const id = createHash('sha256').update(`${me}:${peer}:${draft}:`).update(req.body).digest('hex').slice(0, 24);
  const existing = await ChatMessage.findById(id).lean();
  if (existing) return sendSuccess(res, { data: toLiveMessage(toClientMessage(existing)) });

  await loadPeer(peer);
  if (await isEitherBlocked(me, peer)) throw badRequest('Xabar yozib bo‘lmaydi');
  const conversation = await ensureConversation(me, peer);
  const replyTo = await loadReply(conversation._id, { id: req.query.replyTo });
  const audio = await encodeVoice(req.body).catch((cause) => {
    const error = createHttpError(503, 'Server ovozni tayyorlay olmadi', { code: 'VOICE_ENCODER_FAILED' });
    error.cause = cause;
    throw error;
  });
  let voiceUrl = '';
  try {
    voiceUrl = await savePublicVoice(id, audio);
  } catch {
    await saveVoice(id, audio);
  }
  let row;
  try {
    row = await ChatMessage.create({
      _id: id, conversationId: conversation._id, senderId: me, recipientId: peer,
      voice: { duration, ...(voiceUrl ? { url: voiceUrl } : {}) }, ...(replyTo ? { replyTo } : {}),
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    row = await ChatMessage.findById(id).lean();
    if (!row) throw error;
    return sendSuccess(res, { data: toLiveMessage(toClientMessage(row)) });
  }
  const item = toClientMessage(row);
  publishChatMessage(peer, item);
  publishChatMessage(me, item);
  return sendSuccess(res, { data: toLiveMessage(item) }, 201);
}));

router.get('/:messageId/voice', asyncHandler(async (req, res) => {
  const me = req.authUser._id;
  const id = req.params.messageId.toLowerCase();
  const row = isUserId(id) ? await ChatMessage.findOne({
    _id: id,
    $or: [{ senderId: me }, { recipientId: me }],
    hiddenFor: { $nin: [me] },
    'voice.duration': { $gt: 0 },
  }).select('voice').lean() : null;
  if (!row) throw notFound('Ovozli xabar topilmadi');

  const range = req.get('Range');
  if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) return res.sendStatus(416);
  const publicKey = voiceObjectKeyFromUrl(row.voice?.url) || publicVoiceKey(id);
  const privateOn = Boolean(String(process.env.R2_CHAT_VOICE_BUCKET || '').trim());
  let audio;
  try {
    audio = privateOn ? await readVoice(id, range) : await readPublicVoice(publicKey, range);
  } catch (error) {
    if (error.$metadata?.httpStatusCode === 416) return res.sendStatus(416);
    if (!privateOn) {
      if (isMissingObject(error)) throw notFound('Ovozli xabar topilmadi');
      throw error;
    }
    if (!isMissingObject(error) && error?.code !== 'VOICE_BUCKET_CONFIG' && error?.status !== 503) throw error;
    try {
      audio = await readPublicVoice(publicKey, range);
    } catch (next) {
      if (next.$metadata?.httpStatusCode === 416) return res.sendStatus(416);
      if (isMissingObject(next)) throw notFound('Ovozli xabar topilmadi');
      throw next;
    }
  }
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
}));

module.exports = router;
