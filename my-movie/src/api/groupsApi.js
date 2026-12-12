import { resolveApiBaseUrl } from './apiBase';

const API_BASE_URL = resolveApiBaseUrl();

const groupsFetch = (path, options = {}) =>
  fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

const parseJson = async (response) => {
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok || body?.success === false) {
    const err = new Error(body?.message || 'Guruh so‘rovi muvaffaqiyatsiz');
    err.status = response.status;
    err.details = body?.details;
    err.field = body?.details?.field;
    throw err;
  }
  return body?.data ?? body;
};

export const checkGroupUsernameAvailable = async (username, excludeId = '') => {
  const q = encodeURIComponent(String(username || '').trim());
  const extra = excludeId ? `&exclude=${encodeURIComponent(String(excludeId).trim())}` : '';
  const res = await groupsFetch(`/groups/username-available?username=${q}${extra}`);
  return parseJson(res);
};

export const updateGroupProfile = async (groupId, payload = {}) => {
  const id = encodeURIComponent(String(groupId || '').trim());
  const body = {};
  if (payload.name !== undefined) body.name = payload.name;
  if (payload.description !== undefined) body.description = payload.description;
  if (payload.visibility !== undefined) body.visibility = payload.visibility;
  if (payload.username !== undefined) body.username = payload.username;
  if (payload.avatar !== undefined) body.avatar = payload.avatar;
  if (payload.rotateSecret === true) body.rotateSecret = true;
  const res = await groupsFetch(`/groups/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  forgetMyGroupsCache();
  return parseJson(res);
};

export const fetchGroupMemberCandidates = async () => {
  const res = await groupsFetch('/groups/member-candidates');
  const data = await parseJson(res);
  const items = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
  return items.filter((item) => item && item.id);
};

export const createGroupRequest = async (payload) => {
  const res = await groupsFetch('/groups', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson(res);
};

let myGroupsCache = { at: 0, items: null };

export const fetchMyGroups = async (force = false) => {
  if (!force && myGroupsCache.items && Date.now() - myGroupsCache.at < 30_000) {
    return myGroupsCache.items;
  }
  const res = await groupsFetch('/groups');
  const data = await parseJson(res);
  const items = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
  const list = items.filter((item) => item && item.id);
  myGroupsCache = { at: Date.now(), items: list };
  return list;
};

export const forgetMyGroupsCache = () => {
  myGroupsCache = { at: 0, items: null };
};

export const fetchOwnedGroups = async () => {
  const res = await groupsFetch('/groups/owned');
  const data = await parseJson(res);
  const items = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
  return items.filter((item) => item && item.id);
};

export const deleteGroupRequest = async (groupId) => {
  const id = encodeURIComponent(String(groupId || '').trim());
  const res = await groupsFetch(`/groups/${id}`, { method: 'DELETE' });
  forgetMyGroupsCache();
  return parseJson(res);
};

export const hideGroupRequest = async (groupId) => {
  const id = encodeURIComponent(String(groupId || '').trim());
  const res = await groupsFetch(`/groups/${id}/hide`, { method: 'POST' });
  forgetMyGroupsCache();
  return parseJson(res);
};

export const addGroupMembers = async (groupId, memberIds = []) => {
  const id = encodeURIComponent(String(groupId || '').trim());
  const res = await groupsFetch(`/groups/${id}/members`, {
    method: 'POST',
    body: JSON.stringify({ memberIds }),
  });
  forgetMyGroupsCache();
  return parseJson(res);
};

export const isGroupBlockedError = (err) => err?.details?.code === 'GROUP_BLOCKED';

export const assertGroupVisit = async (groupId) => {
  const id = encodeURIComponent(String(groupId || '').trim());
  const res = await groupsFetch(`/groups/${id}/visit`);
  return parseJson(res);
};

export const blockGroupMember = async (groupId, userId) => {
  const id = encodeURIComponent(String(groupId || '').trim());
  const res = await groupsFetch(`/groups/${id}/block-member`, {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });
  forgetMyGroupsCache();
  return parseJson(res);
};

export const unblockGroupMember = async (groupId, userId) => {
  const id = encodeURIComponent(String(groupId || '').trim());
  const res = await groupsFetch(`/groups/${id}/unblock-member`, {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });
  return parseJson(res);
};

export const kickGroupMember = async (groupId, userId) => {
  const id = encodeURIComponent(String(groupId || '').trim());
  const res = await groupsFetch(`/groups/${id}/kick-member`, {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });
  forgetMyGroupsCache();
  return parseJson(res);
};

export const setGroupWriteAccess = async (groupId, writeAccess) => {
  const id = encodeURIComponent(String(groupId || '').trim());
  const res = await groupsFetch(`/groups/${id}/write-access`, {
    method: 'POST',
    body: JSON.stringify({ writeAccess }),
  });
  return parseJson(res);
};

export const setGroupAllowMedia = async (groupId, allowMedia) => {
  const id = encodeURIComponent(String(groupId || '').trim());
  const res = await groupsFetch(`/groups/${id}/allow-media`, {
    method: 'POST',
    body: JSON.stringify({ allowMedia: allowMedia === true }),
  });
  return parseJson(res);
};

export const setGroupPinAccess = async (groupId, pinAccess) => {
  const id = encodeURIComponent(String(groupId || '').trim());
  const res = await groupsFetch(`/groups/${id}/pin-access`, {
    method: 'POST',
    body: JSON.stringify({ pinAccess }),
  });
  return parseJson(res);
};

export const restrictGroupWrite = async (groupId, { userId, duration } = {}) => {
  const id = encodeURIComponent(String(groupId || '').trim());
  const res = await groupsFetch(`/groups/${id}/restrict-write`, {
    method: 'POST',
    body: JSON.stringify({ userId, duration }),
  });
  return parseJson(res);
};

export const appointGroupAdmin = async (groupId, { userId, title, rights } = {}) => {
  const id = encodeURIComponent(String(groupId || '').trim());
  const res = await groupsFetch(`/groups/${id}/admins`, {
    method: 'POST',
    body: JSON.stringify({ userId, title, rights }),
  });
  return parseJson(res);
};

export const fetchGroup = async (groupId) => {
  const id = encodeURIComponent(String(groupId || '').trim());
  const res = await groupsFetch(`/groups/${id}`);
  const data = await parseJson(res);
  if (!data?.id) {
    const err = new Error('Guruh topilmadi');
    err.status = 404;
    throw err;
  }
  return data;
};

export const lookupGroupInvite = async (slug) => {
  const key = encodeURIComponent(String(slug || '').trim().replace(/^@+/, ''));
  const res = await groupsFetch(`/groups/invite/${key}`);
  const data = await parseJson(res);
  if (!data?.id) {
    const err = new Error('Guruh topilmadi');
    err.status = 404;
    throw err;
  }
  return data;
};

export const joinGroupInvite = async (slug) => {
  const key = encodeURIComponent(String(slug || '').trim().replace(/^@+/, ''));
  const res = await groupsFetch(`/groups/invite/${key}/join`, { method: 'POST' });
  forgetMyGroupsCache();
  const data = await parseJson(res);
  if (!data?.id) {
    const err = new Error('Guruh topilmadi');
    err.status = 404;
    throw err;
  }
  return data;
};

export const fetchGroupMessages = async (groupId) => {
  const id = encodeURIComponent(String(groupId || '').trim());
  const res = await groupsFetch(`/groups/${id}/messages`);
  const data = await parseJson(res);
  const items = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
  return items.filter((item) => item && item.id);
};

export const sendGroupMessageRequest = async (groupId, payload) => {
  const id = encodeURIComponent(String(groupId || '').trim());
  const res = await groupsFetch(`/groups/${id}/messages`, {
    method: 'POST',
    body: JSON.stringify(payload || {}),
  });
  return parseJson(res);
};

const voiceUploadErrors = {
  VOICE_BUCKET_CONFIG: 'Ovozli xabar uchun serverdagi R2 ombori sozlanmagan.',
  VOICE_BUCKET_MISSING: 'Ovozli xabar uchun sozlangan R2 bucket topilmadi.',
  VOICE_BUCKET_ACCESS: 'Serverda ovozli xabarlar R2 bucket’iga yozish ruxsati yo‘q.',
  VOICE_STORAGE_FAILED: 'R2 bilan bog‘lanib bo‘lmadi. Qayta urinib ko‘ring.',
  VOICE_ENCODER_FAILED: 'Server ovozni tayyorlay olmadi. Qayta urinib ko‘ring.',
};

export const sendGroupVoiceRequest = async (groupId, blob, draftId, signal, replyTo = '') => {
  const id = encodeURIComponent(String(groupId || '').trim());
  const draft = encodeURIComponent(String(draftId || '').trim());
  const reply = encodeURIComponent(String(replyTo || '').trim());
  const res = await fetch(`${API_BASE_URL}/groups/${id}/messages/voice/${draft}${reply ? `?replyTo=${reply}` : ''}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'audio/wav' },
    body: blob,
    signal,
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok || body?.success === false || !body?.data?.id) {
    const err = new Error(body?.message || 'Ovozli xabar yuborilmadi');
    err.status = res.status;
    err.userMessage = voiceUploadErrors[body?.details?.code]
      || (res.status === 413
        ? 'Yozuv yuklash limitidan oshdi. Qisqaroq yozuv yuboring.'
        : res.status >= 400 && res.status < 500 && body?.message
          ? body.message
          : 'Yuborilmadi. Qayta urinib ko‘ring.');
    throw err;
  }
  return body.data;
};

export const viewGroupVideoRequest = async (groupId, messageId) => {
  const gid = encodeURIComponent(String(groupId || '').trim());
  const mid = encodeURIComponent(String(messageId || '').trim());
  const res = await groupsFetch(`/groups/${gid}/messages/${mid}/view`, { method: 'POST' });
  return parseJson(res);
};

const groupMessagePath = (groupId, messageId, extra = '') => {
  const gid = encodeURIComponent(String(groupId || '').trim());
  const mid = encodeURIComponent(String(messageId || '').trim());
  return `/groups/${gid}/messages/${mid}${extra}`;
};

export const reactGroupMessageRequest = async (groupId, messageId, emoji, emojiId = '') => {
  const res = await groupsFetch(groupMessagePath(groupId, messageId, '/react'), {
    method: 'POST',
    body: JSON.stringify({ emoji: String(emoji || ''), emojiId: String(emojiId || '') }),
  });
  return parseJson(res);
};

export const editGroupMessageRequest = async (groupId, messageId, text) => {
  const res = await groupsFetch(groupMessagePath(groupId, messageId), {
    method: 'PATCH',
    body: JSON.stringify({ text: String(text || '') }),
  });
  return parseJson(res);
};

export const pinGroupMessageRequest = async (groupId, messageId, forAll = false) => {
  const res = await groupsFetch(groupMessagePath(groupId, messageId, '/pin'), {
    method: 'POST',
    body: JSON.stringify({ forAll: forAll === true }),
  });
  return parseJson(res);
};

export const unpinGroupMessageRequest = async (groupId, messageId) => {
  const res = await groupsFetch(groupMessagePath(groupId, messageId, '/unpin'), { method: 'POST' });
  return parseJson(res);
};

export const deleteGroupMessageRequest = async (groupId, messageId, forAll = false) => {
  const res = await groupsFetch(groupMessagePath(groupId, messageId, '/delete'), {
    method: 'POST',
    body: JSON.stringify({ forAll: forAll === true }),
  });
  return parseJson(res);
};

export const groupVoiceFetchUrl = (groupId, messageId) => {
  const gid = encodeURIComponent(String(groupId || '').trim());
  const mid = encodeURIComponent(String(messageId || '').trim());
  return `${API_BASE_URL}/groups/${gid}/messages/${mid}/voice`;
};

const groupLiveHandlers = new Set();
let groupLiveSource = null;
let groupLiveOpened = false;

const parseLive = (event) => {
  try {
    return JSON.parse(event.data);
  } catch {
    return null;
  }
};

const fanGroupLive = (type, item) => {
  groupLiveHandlers.forEach((handlers) => {
    try {
      if (type === 'item') handlers.onItem?.(item);
      else if (type === 'read') handlers.onRead?.(item);
      else if (type === 'react') handlers.onReact?.(item);
      else if (type === 'gone') handlers.onGone?.(item);
      else if (type === 'pin') handlers.onPin?.(item);
      else if (type === 'write') handlers.onWrite?.(item);
      else if (type === 'settings') handlers.onSettings?.(item);
      else if (type === 'admins') handlers.onAdmins?.(item);
      else if (type === 'members') handlers.onMembers?.(item);
      else if (type === 'deleted') {
        forgetMyGroupsCache();
        handlers.onDeleted?.(item);
      } else if (type === 'reconnect') handlers.onReconnect?.();
    } catch {
      /* Bitta listener xatosi qolganlarni to‘xtatmasin. */
    }
  });
  if (typeof window !== 'undefined' && type !== 'reconnect') {
    window.dispatchEvent(new CustomEvent('violet-group-live', { detail: { type, item } }));
  }
};

const bindGroupLiveSource = (source) => {
  source.onopen = () => {
    if (groupLiveOpened) fanGroupLive('reconnect');
    groupLiveOpened = true;
  };
  source.addEventListener('group', (event) => {
    const item = parseLive(event);
    if (item?.id && item?.groupId) fanGroupLive('item', item);
  });
  source.addEventListener('group-read', (event) => {
    const item = parseLive(event);
    if (item?.groupId && item?.userId) fanGroupLive('read', item);
  });
  source.addEventListener('group-react', (event) => {
    const item = parseLive(event);
    if (item?.id && item?.groupId && item?.userId) fanGroupLive('react', item);
  });
  source.addEventListener('group-gone', (event) => {
    const item = parseLive(event);
    if (item?.id && item?.groupId) fanGroupLive('gone', item);
  });
  source.addEventListener('group-pin', (event) => {
    const item = parseLive(event);
    if (item?.id && item?.groupId) fanGroupLive('pin', item);
  });
  source.addEventListener('group-write', (event) => {
    const item = parseLive(event);
    if (item?.groupId && item?.userId) fanGroupLive('write', item);
  });
  source.addEventListener('group-settings', (event) => {
    const item = parseLive(event);
    if (item?.groupId) fanGroupLive('settings', item);
  });
  source.addEventListener('group-admins', (event) => {
    const item = parseLive(event);
    if (item?.groupId) fanGroupLive('admins', item);
  });
  source.addEventListener('group-members', (event) => {
    const item = parseLive(event);
    if (item?.groupId) fanGroupLive('members', item);
  });
  source.addEventListener('group-deleted', (event) => {
    const item = parseLive(event);
    if (item?.groupId) fanGroupLive('deleted', item);
  });
};

export const openGroupStream = (handlers = {}) => {
  groupLiveHandlers.add(handlers);
  if (!groupLiveSource) {
    groupLiveOpened = false;
    groupLiveSource = new EventSource(`${API_BASE_URL}/groups/stream`, { withCredentials: true });
    bindGroupLiveSource(groupLiveSource);
  }
  return () => {
    groupLiveHandlers.delete(handlers);
    if (groupLiveHandlers.size || !groupLiveSource) return;
    groupLiveSource.close();
    groupLiveSource = null;
    groupLiveOpened = false;
  };
};
