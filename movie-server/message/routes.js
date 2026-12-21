'use strict';

const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const asyncHandler = require('../middleware/asyncHandler');
const { requireAuth } = require('../middleware/auth.middleware');
const { sendSuccess } = require('../utils/response');
const { toMessageSelf } = require('./self');
const { listInbox, openThread, isUserId, isPeerId, loadPeer, pinInboxThread } = require('./thread');
const { searchMessagePeople } = require('./search');
const { listSearchHistory, recordSearchHistory, removeSearchHistory, clearSearchHistory } = require('./searchHistory');
const { sendChatMessage } = require('./send');
const { removeChatMessage, removeChatThread } = require('./remove');
const { editChatMessage } = require('./edit');
const { pinChatMessage, unpinChatMessage } = require('./pin');
const { reactChatMessage } = require('./react');
const { viewChatVideo } = require('./view');
const { attachStream, publishTyping, publishBlock } = require('./live');
const { blockPeer, unblockPeer, isEitherBlocked, otherIdsFor, primeBlocks } = require('./block');
const { isOnline, unwatchPresence, notifyWatcher } = require('../presence/live');
const { listBackgrounds, getMyBackground, saveMyBackground } = require('./background');
const { badRequest } = require('../utils/errors');

primeBlocks().catch(() => {});

/**
 * Xabarlar. Base: /api/messages
 * O‘z kartasi, suhbatni o‘qish va ochiq sahifaga jonli xabar.
 */
const router = Router();

const limitBlocks = rateLimit({
  windowMs: 60_000,
  limit: 12,
  keyGenerator: (req) => String(req.authUser._id),
  message: { success: false, message: 'Juda ko‘p so‘rov. Bir daqiqadan keyin urinib ko‘ring.' },
});

router.use(requireAuth);
router.use(require('./microphone/routes'));

router.get('/me', asyncHandler(async (req, res) => {
  return sendSuccess(res, { data: toMessageSelf(req.authUser) });
}));

router.get('/backgrounds', asyncHandler(async (req, res) => {
  const items = await listBackgrounds();
  return sendSuccess(res, { data: { items } });
}));

router.get('/background', asyncHandler(async (req, res) => {
  const choice = await getMyBackground(req.authUser._id);
  return sendSuccess(res, { data: choice });
}));

router.put('/background', asyncHandler(async (req, res) => {
  const choice = await saveMyBackground(req.authUser._id, req.body?.backgroundId);
  return sendSuccess(res, { data: choice });
}));

router.get('/inbox', asyncHandler(async (req, res) => {
  const items = await listInbox(req.authUser._id);
  return sendSuccess(res, { data: { items } });
}));

router.get('/blocks', asyncHandler(async (req, res) => {
  const ids = await otherIdsFor(req.authUser._id);
  return sendSuccess(res, { data: { ids } });
}));

router.get('/search', asyncHandler(async (req, res) => {
  const lang = String(req.query?.lang || '').startsWith('ru') ? 'ru' : 'uz';
  const result = await searchMessagePeople(req.query?.q, {
    lang,
    excludeUserId: req.authUser._id,
  });
  return sendSuccess(res, { data: result });
}));

router.get('/search-history', asyncHandler(async (req, res) => {
  const result = await listSearchHistory(req.authUser._id);
  return sendSuccess(res, { data: result });
}));

router.post('/search-history', asyncHandler(async (req, res) => {
  const item = await recordSearchHistory(req.authUser._id, req.body);
  return sendSuccess(res, { data: item });
}));

router.delete('/search-history/all', asyncHandler(async (req, res) => {
  const result = await clearSearchHistory(req.authUser._id);
  return sendSuccess(res, { data: result });
}));

router.delete('/search-history', asyncHandler(async (req, res) => {
  const item = await removeSearchHistory(req.authUser._id, req.body);
  return sendSuccess(res, { data: item });
}));

router.get('/stream', (req, res) => {
  attachStream(req.authUser._id, req, res);
});

router.get('/with/:userId', asyncHandler(async (req, res) => {
  const thread = await openThread(req.authUser._id, req.params.userId);
  return sendSuccess(res, { data: thread });
}));

router.post('/with/:userId/block', limitBlocks, asyncHandler(async (req, res) => {
  const me = String(req.authUser._id || '').trim().toLowerCase();
  const peer = String(req.params.userId || '').trim().toLowerCase();
  const result = await blockPeer(me, peer);
  unwatchPresence(peer, me);
  notifyWatcher(peer, me, false);
  publishBlock(peer, { userId: me, blocked: true });
  return sendSuccess(res, { data: result });
}));

router.post('/with/:userId/unblock', limitBlocks, asyncHandler(async (req, res) => {
  const me = String(req.authUser._id || '').trim().toLowerCase();
  const peer = String(req.params.userId || '').trim().toLowerCase();
  const result = await unblockPeer(me, peer);
  notifyWatcher(peer, me, isOnline(me));
  publishBlock(peer, { userId: me, blocked: false });
  return sendSuccess(res, { data: result });
}));

router.post('/with/:userId/pin-inbox', asyncHandler(async (req, res) => {
  const result = await pinInboxThread(
    req.authUser._id,
    req.params.userId,
    req.body?.pinned !== false
  );
  return sendSuccess(res, { data: result });
}));

router.post('/with/:userId/hide-thread', asyncHandler(async (req, res) => {
  const result = await removeChatThread(
    req.authUser._id,
    req.params.userId,
    req.body?.forPeer === true
  );
  return sendSuccess(res, { data: result });
}));

router.post('/with/:userId/typing', asyncHandler(async (req, res) => {
  const me = String(req.authUser._id || '').trim().toLowerCase();
  const peer = String(req.params.userId || '').trim().toLowerCase();
  if (!isUserId(me)) throw badRequest('Hisob topilmadi');
  if (!isPeerId(peer) || me === peer) throw badRequest('Suhbat topilmadi');
  await loadPeer(peer);
  if (await isEitherBlocked(me, peer)) {
    return sendSuccess(res, { data: { typing: false } });
  }
  const typing = req.body?.typing === true;
  publishTyping(peer, { userId: me, typing });
  return sendSuccess(res, { data: { typing } });
}));

router.post('/:messageId/edit', asyncHandler(async (req, res) => {
  const result = await editChatMessage(
    req.authUser._id,
    req.params.messageId,
    req.body?.text,
    req.body?.quoteText
  );
  return sendSuccess(res, { data: result });
}));

router.post('/:messageId/pin', asyncHandler(async (req, res) => {
  const result = await pinChatMessage(
    req.authUser._id,
    req.params.messageId,
    req.body?.forPeer === true
  );
  return sendSuccess(res, { data: result });
}));

router.post('/:messageId/unpin', asyncHandler(async (req, res) => {
  const result = await unpinChatMessage(req.authUser._id, req.params.messageId);
  return sendSuccess(res, { data: result });
}));

router.post('/:messageId/react', asyncHandler(async (req, res) => {
  const result = await reactChatMessage(
    req.authUser._id,
    req.params.messageId,
    req.body?.emoji,
    req.body?.emojiId
  );
  return sendSuccess(res, { data: result });
}));

router.post('/:messageId/view', asyncHandler(async (req, res) => {
  const result = await viewChatVideo(req.authUser._id, req.params.messageId);
  return sendSuccess(res, { data: result });
}));

router.post('/:messageId/hide', asyncHandler(async (req, res) => {
  const result = await removeChatMessage(
    req.authUser._id,
    req.params.messageId,
    req.body?.forPeer === true
  );
  return sendSuccess(res, { data: result });
}));

router.post('/with/:userId', asyncHandler(async (req, res) => {
  const message = await sendChatMessage(
    req.authUser._id,
    req.params.userId,
    req.body?.text,
    req.body?.replyTo,
    req.body?.animated === true,
    req.body?.animationId,
    req.body?.gif,
    req.body?.video,
    req.body?.photos,
    req.body?.clips,
    req.body?.voice,
    req.body?.sticker,
    req.body?.groupShare,
    req.body?.contentShare
  );
  return sendSuccess(res, { data: message }, 201);
}));

module.exports = router;
