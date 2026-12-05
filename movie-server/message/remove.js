'use strict';

const mongoose = require('mongoose');
const { ChatConversation, ChatMessage } = require('./models');
const { isUserId, isPeerId, findConversation } = require('./thread');
const { publishDelete, publishThreadGone } = require('./live');
const { dropStoredVoice } = require('./microphone/voiceStorage');
const { dropStoredVideo, dropStoredPhotos } = require('./view');
const { dropStoredClips } = require('./clips');
const { badRequest, notFound } = require('../utils/errors');

const normalizeId = (value) => String(value || '').trim().toLowerCase();

const eraseMessage = async (row) => {
  const goneId = String(row._id);
  await ChatMessage.updateMany(
    {
      conversationId: row.conversationId,
      'replyTo.messageId': { $regex: `^${goneId}$`, $options: 'i' },
    },
    { $unset: { replyTo: 1 } }
  );
  await dropStoredVideo(row.video);
  await dropStoredPhotos(row.photos);
  await dropStoredClips(row.clips);
  await ChatMessage.deleteOne({ _id: row._id });
  if (row.voice?.duration) await dropStoredVoice(row.voice, goneId);
  return goneId;
};

const removeChatMessage = async (meId, messageId, forPeer) => {
  const me = normalizeId(meId);
  const id = normalizeId(messageId);
  if (!isUserId(me)) throw badRequest('Hisob topilmadi');
  if (!isUserId(id)) throw notFound('Xabar topilmadi');
  const row = await ChatMessage.findById(id).select('conversationId senderId recipientId video voice photos clips hiddenFor').lean();
  if (!row) throw notFound('Xabar topilmadi');
  const sender = normalizeId(row.senderId);
  const recipient = normalizeId(row.recipientId);
  if (me !== sender && me !== recipient) throw notFound('Xabar topilmadi');
  const other = me === sender ? recipient : sender;
  if (forPeer) {
    const goneId = await eraseMessage(row);
    publishDelete(other, { id: goneId });
    return { id: goneId, forPeer: true };
  }
  const updated = await ChatMessage.findOneAndUpdate(
    { _id: row._id },
    { $addToSet: { hiddenFor: new mongoose.Types.ObjectId(me) } },
    { returnDocument: 'after' }
  ).select('conversationId senderId recipientId video voice photos clips hiddenFor').lean();
  const hidden = new Set((updated?.hiddenFor || []).map((item) => normalizeId(item)));
  if ((updated?.photos?.length || updated?.clips?.length) && hidden.has(sender) && hidden.has(recipient)) {
    const goneId = await eraseMessage(updated);
    publishDelete(other, { id: goneId });
    return { id: goneId, forPeer: false };
  }
  return { id: String(row._id), forPeer: false };
};

const dropRowMedia = async (row) => {
  await dropStoredVideo(row.video);
  await dropStoredPhotos(row.photos);
  await dropStoredClips(row.clips);
  await dropStoredClips(row.replyTo?.clips);
  if (row.voice?.url || row.voice?.duration) {
    await dropStoredVoice(row.voice, String(row._id));
  }
};

const removeChatThread = async (meId, peerId, forPeer) => {
  const me = normalizeId(meId);
  const peer = normalizeId(peerId);
  if (!isUserId(me)) throw badRequest('Hisob topilmadi');
  if (!isPeerId(peer) || me === peer) throw badRequest('Suhbat topilmadi');
  const conversation = await findConversation(me, peer);
  if (!conversation) return { gone: true, forPeer: forPeer === true };
  if (forPeer) {
    const rows = await ChatMessage.find({ conversationId: conversation._id })
      .select('video voice photos clips replyTo')
      .lean();
    await Promise.all(rows.map((row) => dropRowMedia(row)));
    await ChatMessage.deleteMany({ conversationId: conversation._id });
    await ChatConversation.deleteOne({ _id: conversation._id });
    publishThreadGone(peer, { peerId: me });
    publishThreadGone(me, { peerId: peer });
    return { gone: true, forPeer: true };
  }
  await ChatMessage.updateMany(
    { conversationId: conversation._id },
    { $addToSet: { hiddenFor: new mongoose.Types.ObjectId(me) } }
  );
  await ChatConversation.updateOne(
    { _id: conversation._id },
    { $addToSet: { hiddenFor: new mongoose.Types.ObjectId(me) } }
  );
  publishThreadGone(me, { peerId: peer });
  return { gone: true, forPeer: false };
};

module.exports = { removeChatMessage, removeChatThread };
