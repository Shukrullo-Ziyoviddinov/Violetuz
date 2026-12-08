'use strict';

const mongoose = require('mongoose');
const { Router } = require('express');
const asyncHandler = require('../middleware/asyncHandler');
const { requireAuth } = require('../middleware/auth.middleware');
const { sendSuccess } = require('../utils/response');
const { badRequest } = require('../utils/errors');
const {
  isPresenceId,
  watchPresence,
  unwatchPresence,
  attachPresenceStream,
} = require('./live');
const { isBlocked } = require('../message/block');
const Group = require('../groups/models/Group.model');

const shareGroupWith = async (leftId, rightId) => {
  const left = String(leftId || '').trim().toLowerCase();
  const right = String(rightId || '').trim().toLowerCase();
  if (!isPresenceId(left) || !isPresenceId(right) || left === right) return false;
  const row = await Group.findOne({
    members: {
      $all: [
        new mongoose.Types.ObjectId(left),
        new mongoose.Types.ObjectId(right),
      ],
    },
  }).select('_id').lean();
  return Boolean(row);
};

/**
 * Sayt bo'ylab onlayn holat. Base: /api/presence
 */
const router = Router();

router.use(requireAuth);

router.get('/stream', (req, res) => {
  attachPresenceStream(req.authUser._id, req, res);
});

router.get('/:userId', asyncHandler(async (req, res) => {
  const target = String(req.params.userId || '').trim().toLowerCase();
  if (!isPresenceId(target)) throw badRequest('Foydalanuvchi topilmadi');
  const me = String(req.authUser._id || '').trim().toLowerCase();
  if (await isBlocked(target, me) && !(await shareGroupWith(me, target))) {
    return sendSuccess(res, { data: { userId: target, online: false } });
  }
  const online = watchPresence(me, target);
  return sendSuccess(res, { data: { userId: target, online } });
}));

router.delete('/:userId', asyncHandler(async (req, res) => {
  const target = String(req.params.userId || '').trim().toLowerCase();
  if (!isPresenceId(target)) throw badRequest('Foydalanuvchi topilmadi');
  unwatchPresence(req.authUser._id, target);
  return sendSuccess(res, { data: { userId: target, online: false } });
}));

module.exports = router;
