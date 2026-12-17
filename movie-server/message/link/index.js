'use strict';

const { ChatMessage } = require('../models');
const { toClientMessage } = require('../thread');
const { publishChatMessage } = require('../live');
const { ALLOWED_ORIGINS } = require('../../config/env');
const { inspectLink, toClientLink } = require('./parse');
const { fetchPreview } = require('./fetchPreview');

const skipMedia = (row) => Boolean(
  row?.voice?.duration
  || row?.gif
  || row?.sticker
  || row?.animationId
  || row?.animated === true
  || (Array.isArray(row?.photos) && row.photos.length)
  || (Array.isArray(row?.clips) && row.clips.length)
  || row?.video?.url
  || row?.groupShare?.slug
  || row?.contentShare?.kind
);

const fillLinkPreview = async (row) => {
  if (!row?._id || skipMedia(row)) return;
  const found = inspectLink(row.text, { origins: ALLOWED_ORIGINS });
  if (!found) return;
  let preview = found;
  if (found.kind === 'link') {
    const fetched = await fetchPreview(found.url);
    if (fetched) preview = { ...found, ...fetched, url: fetched.url || found.url };
  }
  const link = toClientLink(preview);
  if (!link) return;
  await ChatMessage.updateOne({ _id: row._id }, { $set: { link } });
  const saved = await ChatMessage.findById(row._id);
  if (!saved) return;
  const item = toClientMessage(saved);
  const sender = String(saved.senderId || '');
  const recipient = String(saved.recipientId || '');
  try {
    if (recipient) publishChatMessage(recipient, item);
    if (sender) publishChatMessage(sender, item);
  } catch (_err) {
    // Preview saqlanadi. Jonli yangilanish keyingi ochishda keladi.
  }
};

const queueLinkPreview = (row) => {
  if (!row?._id) return;
  setImmediate(() => {
    fillLinkPreview(row).catch(() => {});
  });
};

module.exports = {
  queueLinkPreview,
  toClientLink,
};
