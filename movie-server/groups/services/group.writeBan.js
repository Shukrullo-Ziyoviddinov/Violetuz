const mongoose = require('mongoose');
const { createHttpError, badRequest } = require('../../utils/errors');

const USER_ID_RE = /^[a-f0-9]{24}$/i;

const WRITE_DURATION_MS = {
  '30m': 30 * 60 * 1000,
  '1h': 60 * 60 * 1000,
  '4h': 4 * 60 * 60 * 1000,
  '8h': 8 * 60 * 60 * 1000,
  '1d': 24 * 60 * 60 * 1000,
  '1w': 7 * 24 * 60 * 60 * 1000,
  '1mo': 30 * 24 * 60 * 60 * 1000,
};

const memberKey = (value) => String(value || '').trim().toLowerCase();

const serializeUntil = (row) => {
  if (!row) return '';
  if (row.until == null) return 'forever';
  const at = new Date(row.until).getTime();
  if (!Number.isFinite(at) || at <= Date.now()) return '';
  return new Date(at).toISOString();
};

const banOf = (group, userId) => {
  const id = memberKey(userId);
  if (!id) return null;
  const rows = Array.isArray(group?.writeBans) ? group.writeBans : [];
  return [...rows].reverse().find((row) => memberKey(row?.userId) === id) || null;
};

const activeUntilOf = (group, userId) => serializeUntil(banOf(group, userId));

const writeAccessOf = (raw) => {
  const value = String(raw || 'all').trim().toLowerCase();
  if (value === 'admins' || value === 'none') return value;
  return 'all';
};

const canWriteByAccess = (group, userId) => {
  const me = memberKey(userId);
  const owner = memberKey(group?.ownerId);
  if (!me) return false;
  if (owner && me === owner) return true;
  const access = writeAccessOf(group?.writeAccess);
  if (access === 'all') return true;
  if (access === 'none') return false;
  return (Array.isArray(group?.admins) ? group.admins : []).some(
    (row) => memberKey(row?.userId?._id || row?.userId) === me
  );
};

const pinAccessOf = (raw) => (String(raw || 'admins').trim().toLowerCase() === 'all' ? 'all' : 'admins');

const allowMediaOf = (group) => group?.allowMedia !== false;

const canSendMedia = (group, userId) => {
  if (allowMediaOf(group)) return true;
  const me = memberKey(userId);
  const owner = memberKey(group?.ownerId);
  return Boolean(me && owner && me === owner);
};

const assertCanSendMedia = (group, userId) => {
  if (canSendMedia(group, userId)) return;
  throw createHttpError(403, 'Media yuborish taqiqlangan', {
    code: 'MEDIA_RESTRICTED',
    allowMedia: false,
  });
};

const assertCanWrite = (group, userId) => {
  if (!canWriteByAccess(group, userId)) {
    throw createHttpError(403, 'Yozish taqiqlangan', {
      code: 'WRITE_RESTRICTED',
      writeAccess: writeAccessOf(group?.writeAccess),
    });
  }
  const until = activeUntilOf(group, userId);
  if (!until) return;
  throw createHttpError(403, 'Yozish taqiqlangan', {
    code: 'WRITE_RESTRICTED',
    until,
  });
};

const idsOf = (value) => {
  const raw = memberKey(value);
  const list = [];
  if (value instanceof mongoose.Types.ObjectId) list.push(value);
  else if (USER_ID_RE.test(raw) && mongoose.Types.ObjectId.isValid(raw)) {
    list.push(new mongoose.Types.ObjectId(raw));
  }
  if (raw) list.push(raw);
  return list;
};

/** Qayta qo‘shilish: writeBans ga tegilmaydi — until davom etadi. */
const joinMemberUpdate = (userOid) => ({
  $addToSet: { members: userOid },
  $pull: { hiddenFor: { $in: idsOf(userOid) } },
});

const nextWriteBans = (rows, targetOid, next) => {
  const target = memberKey(targetOid);
  const rest = (Array.isArray(rows) ? rows : [])
    .filter((row) => memberKey(row?.userId) !== target)
    .map((row) => ({
      userId: row.userId,
      until: row.until ?? null,
      duration: String(row.duration || '').trim(),
    }));
  if (next?.clear) return rest;
  return [...rest, {
    userId: targetOid,
    until: next.until ?? null,
    duration: String(next.duration || '').trim(),
  }];
};

const durationUntil = (duration) => {
  const id = String(duration || '').trim();
  if (id === 'clear') return { clear: true };
  if (id === 'forever') return { until: null, duration: 'forever' };
  const ms = WRITE_DURATION_MS[id];
  if (!ms) throw badRequest('Muddat noto‘g‘ri');
  return { until: new Date(Date.now() + ms), duration: id };
};

const durationIdOf = (row) => {
  if (!serializeUntil(row)) return '';
  const raw = String(row?.duration || '').trim();
  if (raw === 'forever' || WRITE_DURATION_MS[raw]) return raw;
  if (row?.until == null) return 'forever';
  return '';
};

const toClientBan = (row) => {
  const userId = memberKey(row?.userId);
  const until = serializeUntil(row);
  if (!userId || !until) return null;
  const duration = durationIdOf(row);
  return { userId, until, ...(duration ? { duration } : {}) };
};

const requireUserOid = (value, missing) => {
  const id = memberKey(value);
  if (!USER_ID_RE.test(id) || !mongoose.Types.ObjectId.isValid(id)) {
    throw missing ? badRequest(missing) : badRequest('A’zo topilmadi');
  }
  return new mongoose.Types.ObjectId(id);
};

module.exports = {
  WRITE_DURATION_MS,
  memberKey,
  serializeUntil,
  banOf,
  activeUntilOf,
  writeAccessOf,
  canWriteByAccess,
  pinAccessOf,
  allowMediaOf,
  canSendMedia,
  assertCanSendMedia,
  assertCanWrite,
  joinMemberUpdate,
  idsOf,
  nextWriteBans,
  durationUntil,
  durationIdOf,
  toClientBan,
  requireUserOid,
};
