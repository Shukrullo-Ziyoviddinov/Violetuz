const mongoose = require('mongoose');
const Group = require('../models/Group.model');
const GroupMessage = require('../models/GroupMessage.model');
const User = require('../../models/User.model');
const { publishGroupMessage, publishGroupRead, publishGroupReact, publishGroupGone, publishGroupPin } = require('../live');
const { clipsOf, clipList, dropStoredClips } = require('../../message/clips');
const { dropStoredVideo, dropStoredPhotos } = require('../../message/view');
const { dropStoredVoice } = require('../../message/microphone/voiceStorage');
const { badRequest, notFound, createHttpError } = require('../../utils/errors');
const { assertCanWrite, assertCanSendMedia } = require('./group.writeBan');
const { ALLOWED_ORIGINS, R2_PUBLIC_URL } = require('../../config/env');
const { inspectLink, toClientLink } = require('../../message/link/parse');
const { fetchPreview } = require('../../message/link/fetchPreview');
const { resolveGroupShare, toClientGroupShare } = require('./group.shareCard');
const { resolveContentShare, toClientContentShare, contentSharePoster, contentSharePinText, paintMovieReply } = require('../../message/contentShare');
const { hydrateContentShares } = require('../../message/contentShare/hydrate');

const USER_ID_RE = /^[a-f0-9]{24}$/i;
const TEXT_MAX = 2000;
const ANIMATION_ID_RE = /^[0-9]{1,12}$/;
const LIST_LIMIT = 200;

const asId = (value) => String(value || '').trim();

const requireObjectId = (value, missing) => {
  const id = asId(value);
  if (!USER_ID_RE.test(id) || !mongoose.Types.ObjectId.isValid(id)) {
    throw missing ? notFound(missing) : badRequest('Hisob topilmadi');
  }
  return id.toLowerCase();
};

const memberKeyOf = (value) => String(value || '').trim().toLowerCase();

const blockedIdsOf = (group) => {
  const set = new Set();
  (Array.isArray(group?.blockedUsers) ? group.blockedUsers : []).forEach((row) => {
    const id = memberKeyOf(row?._id || row?.userId || row);
    if (id) set.add(id);
  });
  return set;
};

const assertViewer = async (userId, groupId) => {
  const me = requireObjectId(userId);
  const id = requireObjectId(groupId, 'Guruh topilmadi');
  const group = await Group.findById(id)
    .select('_id members writeBans ownerId admins writeAccess allowMedia pinAccess visibility blockedUsers')
    .lean();
  if (!group) throw notFound('Guruh topilmadi');
  if (blockedIdsOf(group).has(me)) {
    throw createHttpError(403, 'Siz bu guruhda bloklangansiz', { code: 'GROUP_BLOCKED' });
  }
  const members = (group.members || []).map((row) => String(row || '').trim()).filter(Boolean);
  const joined = members.some((row) => memberKeyOf(row) === me);
  const owner = memberKeyOf(group.ownerId) === me;
  if (!joined && group.visibility !== 'public' && !owner) {
    throw notFound('Guruh topilmadi');
  }
  return { me, groupId: id, members, group, joined };
};

const assertMember = async (userId, groupId) => {
  const view = await assertViewer(userId, groupId);
  if (!view.joined) throw notFound('Guruh topilmadi');
  return view;
};

const cleanText = (value, { allowEmpty = false } = {}) => {
  if (typeof value !== 'string') {
    if (allowEmpty) return '';
    throw badRequest('Xabar bo‘sh');
  }
  const text = value.trim();
  if (!text && !allowEmpty) throw badRequest('Xabar bo‘sh');
  if (text.length > TEXT_MAX) throw badRequest('Xabar juda uzun');
  return text;
};

const animationIdOf = (value) => {
  const id = String(value || '').trim();
  return ANIMATION_ID_RE.test(id) ? id : '';
};

const stickerOf = (value) => {
  const name = String(value || '').trim();
  if (!name || name.length > 180) return '';
  if (name.includes('/') || name.includes('\\') || name.includes('..')) return '';
  if (!/\.tgs$/i.test(name)) return '';
  return name;
};

const gifNameOf = (value) => {
  const name = String(value || '').trim();
  if (!name || name.length > 180) return '';
  if (name.includes('/') || name.includes('\\') || name.includes('..')) return '';
  if (!/\.(mp4|mov)$/i.test(name)) return '';
  return name;
};

const gifOf = (value) => {
  const raw = String(value || '').trim();
  const base = String(R2_PUBLIC_URL || '').replace(/\/+$/, '');
  if (/^https?:\/\//i.test(raw)) {
    if (!base || !raw.startsWith(`${base}/`) || raw.includes('?')) return '';
    try {
      const key = decodeURIComponent(raw.slice(base.length + 1));
      if (!key.startsWith('chatGifs/') || key.includes('..') || key.includes('\\') || key.includes('//')) {
        return '';
      }
      const name = key.slice('chatGifs/'.length);
      return gifNameOf(name) ? raw.slice(0, 500) : '';
    } catch {
      return '';
    }
  }
  const name = gifNameOf(raw);
  if (!name) return '';
  if (!base) return name;
  return `${base}/chatGifs/${encodeURIComponent(name)}`.slice(0, 500);
};

const PHOTO_MAX = 10;

const chatPhotoKey = (url, base) => {
  if (!base || !url.startsWith(`${base}/`) || url.includes('?') || url.includes('#')) return '';
  try {
    const key = decodeURIComponent(url.slice(base.length + 1));
    if (!key.startsWith('chatPhotos/') || key.includes('..') || key.includes('\\') || key.includes('//')) {
      return '';
    }
    return key;
  } catch {
    return '';
  }
};

const photosOf = (raw) => {
  if (raw == null || raw === false) return null;
  if (!Array.isArray(raw)) throw badRequest('Rasm noto‘g‘ri');
  if (!raw.length) return null;
  if (raw.length > PHOTO_MAX) throw badRequest('Rasmlar juda ko‘p');
  const base = String(R2_PUBLIC_URL || '').replace(/\/+$/, '');
  const photos = raw.map((item) => {
    const url = String(typeof item === 'string' ? item : item?.url || '').trim();
    const key = chatPhotoKey(url, base);
    if (!key || !/\.(png|jpe?g|gif|webp|avif)$/i.test(key)) throw badRequest('Rasm manzili noto‘g‘ri');
    return url;
  });
  return [...new Set(photos)];
};

const VIDEO_MAX_SECONDS = 60;
const VOICE_MAX_SECONDS = 60;

const chatVoiceKey = (url, base) => {
  if (!base || !url.startsWith(`${base}/`) || url.includes('?') || url.includes('#')) return '';
  try {
    const key = decodeURIComponent(url.slice(base.length + 1));
    if (!key.startsWith('chatVoice/') || key.includes('..') || key.includes('\\') || key.includes('//')) {
      return '';
    }
    return key;
  } catch {
    return '';
  }
};

const voiceOf = (raw) => {
  if (raw == null || raw === false) return null;
  if (typeof raw !== 'object') throw badRequest('Ovoz noto‘g‘ri');
  const url = String(raw.url || '').trim();
  const base = String(R2_PUBLIC_URL || '').replace(/\/+$/, '');
  const key = chatVoiceKey(url, base);
  if (!key || !/\.mp3$/i.test(key)) throw badRequest('Ovoz manzili noto‘g‘ri');
  const duration = Number(raw.duration);
  if (!Number.isFinite(duration) || duration <= 0 || duration > VOICE_MAX_SECONDS) {
    throw badRequest('Ovoz noto‘g‘ri');
  }
  return { url, duration: Math.round(duration * 10) / 10 };
};

const chatVideoKey = (url, base) => {
  if (!base || !url.startsWith(`${base}/`) || url.includes('?') || url.includes('#')) return '';
  try {
    const key = decodeURIComponent(url.slice(base.length + 1));
    if (!key.startsWith('chatVideos/') || key.includes('..') || key.includes('\\') || key.includes('//')) {
      return '';
    }
    return key;
  } catch {
    return '';
  }
};

const videoOf = (raw) => {
  if (raw == null || raw === false) return null;
  if (typeof raw !== 'object') throw badRequest('Video noto‘g‘ri');
  const url = String(raw.url || '').trim();
  const base = String(R2_PUBLIC_URL || '').replace(/\/+$/, '');
  const key = chatVideoKey(url, base);
  if (!key || !/\.(mp4|webm|mov)$/i.test(key)) throw badRequest('Video manzili noto‘g‘ri');
  const posterUrl = String(raw.poster || '').trim();
  const posterKey = posterUrl ? chatVideoKey(posterUrl, base) : '';
  if (posterUrl && (!posterKey || !/\.jpe?g$/i.test(posterKey))) throw badRequest('Video manzili noto‘g‘ri');
  const duration = Number(raw.duration);
  const start = Number(raw.start) || 0;
  if (!Number.isFinite(duration) || duration <= 0 || duration > VIDEO_MAX_SECONDS) {
    throw badRequest('Video 1 daqiqadan oshmasligi kerak');
  }
  if (!Number.isFinite(start) || start < 0 || start + duration > VIDEO_MAX_SECONDS + 0.05) {
    throw badRequest('Video 1 daqiqadan oshmasligi kerak');
  }
  return {
    url,
    duration: Math.round(duration * 10) / 10,
    start: Math.round(start * 10) / 10,
    viewOnce: raw.viewOnce === true,
    ...(posterUrl ? { poster: posterUrl } : {}),
  };
};

const hiddenFrom = (row, userId) => (row?.hiddenFor || []).some(
  (item) => String(item || '').trim().toLowerCase() === String(userId || '').trim().toLowerCase()
);

const toReply = (value) => {
  const text = String(value?.text || '').trim();
  if (!text) return null;
  const clips = clipList(value);
  return {
    id: String(value.messageId || value.id || ''),
    senderId: String(value.senderId || ''),
    text,
    ...(value.animated || value.animationId ? { animated: true } : {}),
    ...(value.animationId ? { animationId: String(value.animationId) } : {}),
    ...(value.gif ? { gif: String(value.gif) } : {}),
    ...(value.sticker ? { sticker: String(value.sticker) } : {}),
    ...(String(value.photo || '').trim() ? { photo: String(value.photo).trim() } : {}),
    ...(clips.length ? { clips } : {}),
    ...(() => {
      const url = String(value.video?.url || '').trim();
      const poster = String(value.video?.poster || value.video?.still || '').trim();
      if (!url && !poster) return {};
      return {
        video: {
          ...(url ? {
            url,
            duration: Number(value.video.duration) || 0,
            start: Number(value.video.start) || 0,
          } : {}),
          ...(poster ? { poster } : {}),
        },
      };
    })(),
  };
};

const loadReply = async (groupId, rawReply) => {
  const replyId = asId(rawReply?.id || rawReply?.messageId);
  if (!USER_ID_RE.test(replyId) || !mongoose.Types.ObjectId.isValid(replyId)) return null;
  const source = await GroupMessage.findOne({
    _id: replyId,
    groupId,
  }).select('senderId text animated animationId gif sticker voice photos clips video groupShare contentShare').lean();
  const sourceText = String(source?.text || '').trim()
    || String(source?.groupShare?.name || '').trim()
    || contentSharePinText(source?.contentShare)
    || (source?.sticker ? 'Stiker' : '')
    || (source?.gif ? 'GIF' : '')
    || (source?.voice?.duration ? 'Ovozli xabar' : '')
    || (source?.photos?.length ? 'Rasm' : '')
    || (source?.clips?.length || source?.video?.url ? 'Video' : '');
  if (!sourceText) return null;
  const sourceAnimationId = animationIdOf(source?.animationId);
  const sourceGif = gifOf(source?.gif);
  const sourceSticker = stickerOf(source?.sticker);
  const sourceClips = clipList(source);
  const photo = String((Array.isArray(source?.photos) ? source.photos : []).find(Boolean) || '').trim();
  const sharePoster = contentSharePoster(source?.contentShare);
  return {
    messageId: String(source._id),
    senderId: String(source.senderId || ''),
    text: sourceText.slice(0, TEXT_MAX),
    ...(source.animated || sourceAnimationId ? { animated: true } : {}),
    ...(sourceAnimationId ? { animationId: sourceAnimationId } : {}),
    ...(sourceGif ? { gif: sourceGif } : {}),
    ...(sourceSticker ? { sticker: sourceSticker } : {}),
    ...(photo ? { photo } : {}),
    ...(sourceClips.length ? { clips: sourceClips } : {}),
    ...(source.video?.url ? {
      video: {
        url: String(source.video.url),
        duration: Number(source.video.duration) || 0,
        start: Number(source.video.start) || 0,
        ...(source.video.poster ? { poster: String(source.video.poster) } : {}),
      },
    } : sharePoster ? { video: { poster: sharePoster } } : {}),
  };
};

const viewerSawOnce = (row, viewerId) => {
  const viewOnce = row?.video?.viewOnce === true;
  if (!viewOnce) return false;
  const viewer = String(viewerId || '').trim().toLowerCase();
  const sender = String(row.senderId || '').trim().toLowerCase();
  if (!viewer || viewer === sender) return false;
  return (row.video.viewedBy || []).some((id) => String(id).trim().toLowerCase() === viewer);
};

const reactionsOf = (row) => (Array.isArray(row?.reactions) ? row.reactions : [])
  .map((item) => ({
    userId: String(item.userId || ''),
    emoji: String(item.emoji || ''),
    ...(item.emojiId ? { emojiId: String(item.emojiId) } : {}),
    at: item.at || null,
  }))
  .filter((item) => item.userId && item.emoji);

const skipLinkMedia = (row) => Boolean(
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

const linkOf = (row) => {
  if (skipLinkMedia(row)) return null;
  return toClientLink(row.link) || toClientLink(inspectLink(row.text, { origins: ALLOWED_ORIGINS }));
};

const fillGroupLinkPreview = async (row, members) => {
  if (!row?._id || skipLinkMedia(row)) return;
  const found = inspectLink(row.text, { origins: ALLOWED_ORIGINS });
  if (!found) return;
  let preview = found;
  if (found.kind === 'link') {
    const fetched = await fetchPreview(found.url);
    if (fetched) preview = { ...found, ...fetched, url: fetched.url || found.url };
  }
  const link = toClientLink(preview);
  if (!link) return;
  await GroupMessage.updateOne({ _id: row._id }, { $set: { link } });
  const saved = await GroupMessage.findById(row._id).lean();
  if (!saved) return;
  const item = await attachSenders(toClientMessage(saved, ''));
  if (!item) return;
  try {
    publishGroupMessage(members, item);
  } catch (_err) {
    /* Preview saqlanadi. */
  }
};

const queueGroupLinkPreview = (row, members) => {
  if (!row?._id) return;
  setImmediate(() => {
    fillGroupLinkPreview(row, members).catch(() => {});
  });
};

const toClientMessage = (row, viewerId = '') => {
  if (viewerSawOnce(row, viewerId)) return null;
  if (viewerId && hiddenFrom(row, viewerId)) return null;
  const viewer = String(viewerId || '').trim().toLowerCase();
  const pinFor = viewer
    ? (row.pinnedFor || []).find(
      (entry) => String(entry?.userId || '').trim().toLowerCase() === viewer
    )
    : null;
  const quoted = toReply(row.replyTo);
  const link = linkOf(row);
  return {
    id: String(row._id || row.id || ''),
    groupId: String(row.groupId || ''),
    senderId: String(row.senderId || ''),
    text: String(row.text || ''),
    ...(link ? { link } : {}),
    ...(toClientGroupShare(row) ? { groupShare: toClientGroupShare(row) } : {}),
    ...(toClientContentShare(row) ? { contentShare: toClientContentShare(row) } : {}),
    animated: row.animated === true || Boolean(row.animationId),
    ...(row.animationId ? { animationId: String(row.animationId) } : {}),
    ...(row.gif ? { gif: String(row.gif) } : {}),
    ...(row.sticker ? { sticker: String(row.sticker) } : {}),
    ...(Array.isArray(row.photos) && row.photos.length ? {
      photos: row.photos.map((item) => String(item || '').trim()).filter(Boolean),
    } : {}),
    ...(clipList(row).length ? { clips: clipList(row) } : {}),
    ...(row.voice?.duration ? {
      voice: {
        duration: Number(row.voice.duration),
        ...(row.voice.url ? { url: String(row.voice.url) } : {}),
      },
    } : {}),
    ...(row.video?.url ? {
      video: {
        url: String(row.video.url),
        duration: Number(row.video.duration) || 0,
        start: Number(row.video.start) || 0,
        viewOnce: row.video.viewOnce === true,
        ...(row.video.poster ? { poster: String(row.video.poster) } : {}),
      },
    } : {}),
    createdAt: row.createdAt || null,
    ...(quoted ? { replyTo: quoted } : {}),
    pinned: Boolean(pinFor),
    ...(pinFor?.at ? { pinnedAt: pinFor.at } : {}),
    reactions: reactionsOf(row),
    reads: (Array.isArray(row.reads) ? row.reads : [])
      .map((entry) => ({
        userId: String(entry?.userId || ''),
        at: entry?.at || null,
      }))
      .filter((entry) => entry.userId)
      .sort((left, right) => new Date(left.at || 0) - new Date(right.at || 0)),
  };
};

const addUserId = (ids, seen, raw) => {
  const id = String(raw || '').trim().toLowerCase();
  if (!USER_ID_RE.test(id) || seen.has(id)) return;
  seen.add(id);
  ids.push(id);
};

const faceOf = (byId, raw) => {
  const user = byId.get(String(raw || '').trim().toLowerCase());
  if (!user) return null;
  return {
    ...(user.name ? { name: String(user.name) } : {}),
    ...(user.avatar ? { avatar: String(user.avatar) } : {}),
  };
};

const attachSenders = async (value) => {
  const many = Array.isArray(value);
  const list = (many ? value : [value]).filter(Boolean);
  const ids = [];
  const seen = new Set();
  list.forEach((item) => {
    addUserId(ids, seen, item?.senderId);
    (Array.isArray(item?.reads) ? item.reads : []).forEach((row) => addUserId(ids, seen, row?.userId));
    (Array.isArray(item?.reactions) ? item.reactions : []).forEach((row) => addUserId(ids, seen, row?.userId));
  });
  if (!ids.length) return many ? list : list[0] || value;
  const users = await User.find({ _id: { $in: ids } }).select('name avatar').lean();
  const byId = new Map(users.map((user) => [String(user._id).toLowerCase(), user]));
  const painted = list.map((item) => {
    const sender = faceOf(byId, item.senderId);
    const reads = (Array.isArray(item.reads) ? item.reads : []).map((row) => {
      const face = faceOf(byId, row?.userId);
      return face ? { ...row, ...face } : row;
    });
    const reactions = (Array.isArray(item.reactions) ? item.reactions : []).map((row) => {
      const face = faceOf(byId, row?.userId);
      return face ? { ...row, ...face } : row;
    });
    return {
      ...item,
      ...(sender?.name ? { senderName: sender.name } : {}),
      ...(sender?.avatar ? { senderAvatar: sender.avatar } : {}),
      reads,
      reactions,
    };
  });
  return many ? painted : painted[0];
};

const markGroupRead = async (me, groupId) => {
  const meOid = new mongoose.Types.ObjectId(me);
  const now = new Date();
  const updated = await Group.updateOne(
    { _id: groupId, members: meOid, 'reads.userId': meOid },
    { $set: { 'reads.$.at': now } }
  );
  if (updated.matchedCount) return;
  await Group.updateOne(
    { _id: groupId, members: meOid },
    { $push: { reads: { userId: meOid, at: now } } }
  );
};

const listGroupMessages = async (userId, groupId) => {
  const { me, groupId: id, members, joined } = await assertViewer(userId, groupId);
  const meOid = new mongoose.Types.ObjectId(me);
  const rows = await GroupMessage.find({
    groupId: id,
    hiddenFor: { $nin: [meOid] },
  })
    .sort({ createdAt: -1 })
    .limit(LIST_LIMIT)
    .lean();
  const replyIds = [...new Set(rows
    .map((row) => String(row.replyTo?.messageId || '').trim())
    .filter((id) => USER_ID_RE.test(id)))];
  if (replyIds.length) {
    const quoted = await GroupMessage.find({ _id: { $in: replyIds }, groupId: id }).select('_id contentShare').lean();
    const sources = new Map(quoted.map((row) => [String(row._id).toLowerCase(), row]));
    rows.forEach((row) => {
      const quotedId = String(row.replyTo?.messageId || '').trim().toLowerCase();
      if (!quotedId || !row.replyTo) return;
      row.replyTo = paintMovieReply(row.replyTo, sources.get(quotedId));
    });
  }
  if (joined) {
    await markGroupRead(me, id);
    const now = new Date();
    const marked = await GroupMessage.updateMany(
      { groupId: id, senderId: { $ne: meOid }, 'reads.userId': { $ne: meOid } },
      { $push: { reads: { userId: meOid, at: now } } }
    );
    if (marked.modifiedCount) {
      try {
        publishGroupRead(members, { groupId: id, userId: me, at: now.toISOString() });
      } catch (_err) {
        /* O‘qilgan holat keyin yangilanadi. */
      }
    }
  }
  const items = await attachSenders(rows.reverse().map((row) => toClientMessage(row, me)).filter(Boolean));
  return hydrateContentShares(items);
};

const sendGroupMessage = async (userId, groupId, payload = {}) => {
  const { me, groupId: id, members, group } = await assertMember(userId, groupId);
  assertCanWrite(group, me);
  const clips = clipsOf(payload.clips);
  const photos = clips ? null : photosOf(payload.photos);
  const video = clips || photos ? null : videoOf(payload.video);
  const voice = clips || photos || video ? null : voiceOf(payload.voice);
  const wantAnim = String(payload.animationId || '').trim() !== '';
  const wantGif = String(payload.gif || '').trim() !== '';
  const wantSticker = String(payload.sticker || '').trim() !== '';
  const animationId = clips || photos || video || voice ? '' : animationIdOf(payload.animationId);
  if (wantAnim && !clips && !photos && !video && !voice && !animationId) {
    throw badRequest('Animatsiya noto‘g‘ri');
  }
  const gif = clips || photos || video || voice || animationId ? '' : gifOf(payload.gif);
  if (wantGif && !clips && !photos && !video && !voice && !animationId && !gif) {
    throw badRequest('GIF noto‘g‘ri');
  }
  const sticker = clips || photos || video || voice || animationId || gif ? '' : stickerOf(payload.sticker);
  if (wantSticker && !clips && !photos && !video && !voice && !animationId && !gif && !sticker) {
    throw badRequest('Stiker noto‘g‘ri');
  }
  if (clips || photos || video || voice) assertCanSendMedia(group, me);
  const groupShare = clips || photos || video || voice || animationId || gif || sticker
    ? null
    : await resolveGroupShare(payload.groupShare);
  const contentShare = clips || photos || video || voice || animationId || gif || sticker || groupShare
    ? null
    : await resolveContentShare(payload.contentShare, me);
  const hasMedia = Boolean(clips || photos || video || voice || animationId || gif || sticker || groupShare || contentShare);
  const text = hasMedia
    ? cleanText(payload.text || '', { allowEmpty: true })
    : cleanText(payload.text);
  const animated = Boolean(animationId)
    || (payload.animated === true && text.length <= 32 && !/\p{L}/u.test(text));
  const replyTo = await loadReply(id, payload.replyTo);
  if (!(await Group.exists({ _id: id }))) {
    try { await dropStoredVideo(video); } catch (_err) { /* guruh yo‘q */ }
    try { await dropStoredPhotos(photos); } catch (_err) { /* guruh yo‘q */ }
    try { await dropStoredClips(clips); } catch (_err) { /* guruh yo‘q */ }
    throw notFound('Guruh topilmadi');
  }

  const row = await GroupMessage.create({
    groupId: id,
    senderId: me,
    text,
    ...(animated ? { animated: true } : {}),
    ...(animationId ? { animationId } : {}),
    ...(gif ? { gif } : {}),
    ...(sticker ? { sticker } : {}),
    ...(photos ? { photos } : {}),
    ...(clips ? { clips } : {}),
    ...(video ? { video } : {}),
    ...(voice ? { voice } : {}),
    ...(groupShare ? { groupShare } : {}),
    ...(contentShare ? { contentShare } : {}),
    ...(replyTo ? { replyTo } : {}),
  });

  await Group.updateOne({ _id: id }, { $set: { updatedAt: new Date() } });
  const item = await attachSenders(toClientMessage(row, ''));
  if (item) {
    try {
      publishGroupMessage(members, item);
    } catch (_err) {
      /* Saqlangan xabar qoladi. Ochiq sahifa keyin o‘qib oladi. */
    }
  }
  if (!groupShare && !contentShare) queueGroupLinkPreview(row, members);
  return item;
};

const viewGroupVideo = async (userId, groupId, messageId) => {
  const { me, groupId: gid } = await assertMember(userId, groupId);
  const id = requireObjectId(messageId, 'Xabar topilmadi');
  const row = await GroupMessage.findOne({
    _id: id,
    groupId: gid,
    'video.viewOnce': true,
  }).select('senderId video').lean();
  if (!row?.video?.url) throw notFound('Xabar topilmadi');
  if (String(row.senderId).trim().toLowerCase() === me) throw notFound('Xabar topilmadi');
  await GroupMessage.updateOne(
    { _id: id, groupId: gid },
    { $addToSet: { 'video.viewedBy': new mongoose.Types.ObjectId(me) } }
  );
  return { id: String(row._id) };
};

const loadGroupMessage = async (userId, groupId, messageId) => {
  const { me, groupId: gid, members, group } = await assertMember(userId, groupId);
  const id = requireObjectId(messageId, 'Xabar topilmadi');
  const row = await GroupMessage.findOne({ _id: id, groupId: gid }).lean();
  if (!row || hiddenFrom(row, me)) throw notFound('Xabar topilmadi');
  return { me, groupId: gid, members, row, group };
};

const reactGroupMessage = async (userId, groupId, messageId, rawEmoji, rawEmojiId) => {
  const { me, groupId: gid, members, row } = await loadGroupMessage(userId, groupId, messageId);
  const emoji = String(rawEmoji || '').trim();
  if (emoji.length > 32) throw badRequest('Reaksiya noto‘g‘ri');
  const emojiId = String(rawEmojiId || '').trim().slice(0, 32);
  const mine = (row.reactions || []).find(
    (item) => String(item.userId || '').trim().toLowerCase() === me
  );
  if (emoji && mine?.emoji === emoji) {
    return {
      id: String(row._id),
      groupId: gid,
      userId: me,
      emoji: mine.emoji,
      ...(mine.emojiId ? { emojiId: String(mine.emojiId) } : {}),
      at: mine.at ? new Date(mine.at).toISOString() : null,
      reactions: reactionsOf(row),
    };
  }
  const user = new mongoose.Types.ObjectId(me);
  const at = new Date();
  await GroupMessage.updateOne(
    { _id: row._id, groupId: gid },
    { $pull: { reactions: { userId: user } } }
  );
  await GroupMessage.updateOne(
    { _id: row._id, groupId: gid },
    { $pull: { reactions: { userId: me } } }
  );
  if (emoji) {
    await GroupMessage.updateOne(
      { _id: row._id, groupId: gid },
      { $push: { reactions: { userId: user, emoji, emojiId, at } } }
    );
  }
  const saved = await GroupMessage.findOne({ _id: row._id, groupId: gid }).select('reactions').lean();
  const reactions = reactionsOf(saved || row);
  const payload = {
    id: String(row._id),
    groupId: gid,
    userId: me,
    emoji: emoji || '',
    ...(emoji && emojiId ? { emojiId } : {}),
    at: emoji ? at.toISOString() : null,
    reactions,
  };
  try {
    publishGroupReact(members, payload);
  } catch (_err) {
    /* Reaksiya saqlangan. */
  }
  return payload;
};

const editGroupMessage = async (userId, groupId, messageId, rawText) => {
  const { me, groupId: gid, members, row, group } = await loadGroupMessage(userId, groupId, messageId);
  assertCanWrite(group, me);
  if (String(row.senderId || '').trim().toLowerCase() !== me) throw notFound('Xabar topilmadi');
  if (row.gif || row.sticker || row.animationId || row.photos?.length || row.clips?.length || row.video?.url || row.voice?.duration || row.groupShare?.slug || row.contentShare?.kind) {
    throw badRequest('Bu xabarni tahrirlab bo‘lmaydi');
  }
  const text = cleanText(rawText);
  const saved = await GroupMessage.findOneAndUpdate(
    { _id: row._id, groupId: gid, senderId: new mongoose.Types.ObjectId(me) },
    { $set: { text }, $unset: { link: 1 } },
    { returnDocument: 'after' }
  ).lean();
  if (!saved) throw notFound('Xabar topilmadi');
  const item = await attachSenders(toClientMessage(saved, me));
  if (item) {
    try {
      publishGroupMessage(members, item);
    } catch (_err) {
      /* Tahrir saqlangan. */
    }
  }
  queueGroupLinkPreview(saved, members);
  return item;
};

const adminUserIdOf = (row) => String(row?.userId?._id || row?.userId || '').trim().toLowerCase();

const canPinGroupMessage = (me, group) => {
  if (!me) return false;
  if (String(group?.pinAccess || '').trim().toLowerCase() === 'all') return true;
  const owner = String(group?.ownerId || '').trim().toLowerCase();
  if (owner && me === owner) return true;
  return (Array.isArray(group?.admins) ? group.admins : []).some(
    (rowAdmin) => adminUserIdOf(rowAdmin) === me && rowAdmin?.rights?.pinMessage === true
  );
};

const pinGroupMessage = async (userId, groupId, messageId, forAll) => {
  const { me, groupId: gid, members, row, group } = await loadGroupMessage(userId, groupId, messageId);
  if (!canPinGroupMessage(me, group)) {
    throw createHttpError(403, 'Xabarni qadash huquqi yo‘q');
  }
  const at = new Date();
  const ids = forAll === true ? members : [me];
  for (const id of ids) {
    const user = new mongoose.Types.ObjectId(id);
    await GroupMessage.updateOne({ _id: row._id }, { $pull: { pinnedFor: { userId: user } } });
    await GroupMessage.updateOne({ _id: row._id }, { $push: { pinnedFor: { userId: user, at } } });
  }
  if (forAll === true) {
    try {
      publishGroupPin(members, {
        groupId: gid,
        id: String(row._id),
        pinned: true,
        pinnedAt: at,
      });
    } catch (_err) {
      /* Qadalgan. */
    }
  }
  return { id: String(row._id), groupId: gid, pinned: true, pinnedAt: at };
};

const unpinGroupMessage = async (userId, groupId, messageId) => {
  const { me, groupId: gid, row, group } = await loadGroupMessage(userId, groupId, messageId);
  if (!canPinGroupMessage(me, group)) {
    throw createHttpError(403, 'Xabarni qadash huquqi yo‘q');
  }
  await GroupMessage.updateOne(
    { _id: row._id },
    { $pull: { pinnedFor: { userId: new mongoose.Types.ObjectId(me) } } }
  );
  return { id: String(row._id), groupId: gid, pinned: false };
};

const canWipeGroupMessage = (me, row, group) => {
  const sender = String(row?.senderId || '').trim().toLowerCase();
  if (me && sender && me === sender) return true;
  const owner = String(group?.ownerId || '').trim().toLowerCase();
  if (me && owner && me === owner) return true;
  return (Array.isArray(group?.admins) ? group.admins : []).some(
    (rowAdmin) => adminUserIdOf(rowAdmin) === me && rowAdmin?.rights?.deleteMessages === true
  );
};

const removeGroupMessage = async (userId, groupId, messageId, forAll) => {
  const { me, groupId: gid, members, row } = await loadGroupMessage(userId, groupId, messageId);
  if (forAll === true) {
    const group = await Group.findById(gid).select('ownerId admins').lean();
    if (!canWipeGroupMessage(me, row, group)) {
      throw createHttpError(403, 'Bu xabarni hammaga o‘chirib bo‘lmaydi');
    }
    await GroupMessage.updateMany(
      { groupId: gid, 'replyTo.messageId': String(row._id) },
      { $unset: { replyTo: 1 } }
    );
    await dropStoredVideo(row.video);
    await dropStoredPhotos(row.photos);
    await dropStoredClips(row.clips);
    const goneId = String(row._id);
    await GroupMessage.deleteOne({ _id: row._id, groupId: gid });
    if (row.voice?.duration) await dropStoredVoice(row.voice, goneId);
    try {
      publishGroupGone(members, { groupId: gid, id: String(row._id) });
    } catch (_err) {
      /* O‘chirilgan. */
    }
    return { id: String(row._id), groupId: gid, forAll: true };
  }
  await GroupMessage.updateOne(
    { _id: row._id, groupId: gid },
    { $addToSet: { hiddenFor: new mongoose.Types.ObjectId(me) } }
  );
  return { id: String(row._id), groupId: gid, forAll: false };
};

module.exports = {
  assertMember,
  assertViewer,
  toClientMessage,
  attachSenders,
  loadReply,
  listGroupMessages,
  sendGroupMessage,
  viewGroupVideo,
  reactGroupMessage,
  editGroupMessage,
  pinGroupMessage,
  unpinGroupMessage,
  removeGroupMessage,
};
