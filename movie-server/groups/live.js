'use strict';

const clients = new Map();

const streamKey = (userId) => String(userId || '').trim().toLowerCase();

const addClient = (userId, res) => {
  const key = streamKey(userId);
  if (!key || !res) return () => {};
  let bucket = clients.get(key);
  if (!bucket) {
    bucket = new Set();
    clients.set(key, bucket);
  }
  bucket.add(res);
  return () => {
    bucket.delete(res);
    if (!bucket.size) clients.delete(key);
  };
};

const writeToMembers = (memberIds, payload) => {
  let sent = 0;
  const seen = new Set();
  for (const userId of memberIds || []) {
    const key = streamKey(userId);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const bucket = clients.get(key);
    if (!bucket?.size) continue;
    for (const res of [...bucket]) {
      try {
        res.write(payload);
        if (typeof res.flush === 'function') res.flush();
        sent += 1;
      } catch (_err) {
        bucket.delete(res);
      }
    }
    if (!bucket.size) clients.delete(key);
  }
  return sent;
};

const publishGroupMessage = (memberIds, item) => {
  if (!item?.id || !item?.groupId) return 0;
  return writeToMembers(memberIds, `event: group\ndata: ${JSON.stringify(item)}\n\n`);
};

const publishGroupRead = (memberIds, payload) => {
  const groupId = String(payload?.groupId || '');
  const userId = String(payload?.userId || '');
  if (!groupId || !userId) return 0;
  return writeToMembers(memberIds, `event: group-read\ndata: ${JSON.stringify({
    groupId,
    userId,
    at: payload.at || new Date().toISOString(),
  })}\n\n`);
};

const publishGroupReact = (memberIds, payload) => {
  const groupId = String(payload?.groupId || '');
  const id = String(payload?.id || '');
  const userId = String(payload?.userId || '');
  if (!groupId || !id || !userId) return 0;
  return writeToMembers(memberIds, `event: group-react\ndata: ${JSON.stringify(payload)}\n\n`);
};

const publishGroupPin = (memberIds, payload) => {
  const groupId = String(payload?.groupId || '');
  const id = String(payload?.id || '');
  if (!groupId || !id) return 0;
  return writeToMembers(memberIds, `event: group-pin\ndata: ${JSON.stringify({
    groupId,
    id,
    pinned: payload.pinned === true,
    pinnedAt: payload.pinnedAt || new Date().toISOString(),
  })}\n\n`);
};

const publishGroupMembers = (memberIds, payload) => {
  const groupId = String(payload?.groupId || '');
  if (!groupId) return 0;
  return writeToMembers(memberIds, `event: group-members\ndata: ${JSON.stringify({
    groupId,
    removedUserId: payload.removedUserId || '',
    addedUserIds: Array.isArray(payload.addedUserIds) ? payload.addedUserIds : [],
  })}\n\n`);
};

const publishGroupAdmins = (memberIds, payload) => {
  const groupId = String(payload?.groupId || '');
  if (!groupId) return 0;
  return writeToMembers(memberIds, `event: group-admins\ndata: ${JSON.stringify({
    groupId,
    adminIds: Array.isArray(payload.adminIds) ? payload.adminIds : [],
    admins: Array.isArray(payload.admins) ? payload.admins : [],
  })}\n\n`);
};

const publishGroupSettings = (memberIds, payload) => {
  const groupId = String(payload?.groupId || '');
  if (!groupId) return 0;
  const body = { groupId };
  if (payload.writeAccess != null) {
    body.writeAccess = payload.writeAccess === 'admins' || payload.writeAccess === 'none'
      ? payload.writeAccess
      : 'all';
  }
  if (payload.allowMedia !== undefined) {
    body.allowMedia = payload.allowMedia !== false;
  }
  if (payload.pinAccess != null) {
    body.pinAccess = payload.pinAccess === 'all' ? 'all' : 'admins';
  }
  if (payload.name != null) body.name = String(payload.name || '').trim();
  if (payload.description != null) body.description = String(payload.description || '');
  if (payload.avatar !== undefined) body.avatar = String(payload.avatar || '');
  if (payload.visibility === 'public' || payload.visibility === 'secret') {
    body.visibility = payload.visibility;
  }
  if (payload.username !== undefined) body.username = String(payload.username || '');
  if (payload.secretToken !== undefined) body.secretToken = String(payload.secretToken || '');
  return writeToMembers(memberIds, `event: group-settings\ndata: ${JSON.stringify(body)}\n\n`);
};

const publishGroupWrite = (memberIds, payload) => {
  const groupId = String(payload?.groupId || '');
  const userId = String(payload?.userId || '');
  if (!groupId || !userId) return 0;
  return writeToMembers(memberIds, `event: group-write\ndata: ${JSON.stringify({
    groupId,
    userId,
    until: payload.until || '',
    duration: payload.duration || '',
    off: payload.off === true,
  })}\n\n`);
};

const publishGroupGone = (memberIds, payload) => {
  const groupId = String(payload?.groupId || '');
  const id = String(payload?.id || '');
  if (!groupId || !id) return 0;
  return writeToMembers(memberIds, `event: group-gone\ndata: ${JSON.stringify({
    groupId,
    id,
  })}\n\n`);
};

const publishGroupDeleted = (memberIds, groupId) => {
  const id = String(groupId || '').trim();
  if (!id) return 0;
  return writeToMembers(memberIds, `event: group-deleted\ndata: ${JSON.stringify({ groupId: id })}\n\n`);
};

const attachGroupStream = (userId, req, res) => {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();
  res.write('retry: 3000\n\n');

  const remove = addClient(userId, res);
  let beat = null;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    clearInterval(beat);
    remove();
  };
  beat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch (_err) {
      close();
    }
  }, 25000);
  if (typeof beat.unref === 'function') beat.unref();
  req.on('close', close);
  res.on('close', close);
  res.on('error', close);
};

module.exports = {
  attachGroupStream,
  publishGroupMessage,
  publishGroupRead,
  publishGroupReact,
  publishGroupGone,
  publishGroupDeleted,
  publishGroupPin,
  publishGroupWrite,
  publishGroupSettings,
  publishGroupAdmins,
  publishGroupMembers,
};
