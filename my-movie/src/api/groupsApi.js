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

export const checkGroupUsernameAvailable = async (username) => {
  const q = encodeURIComponent(String(username || '').trim());
  const res = await groupsFetch(`/groups/username-available?username=${q}`);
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

export const fetchMyGroups = async () => {
  if (myGroupsCache.items && Date.now() - myGroupsCache.at < 30_000) {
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

export const kickGroupMember = async (groupId, userId) => {
  const id = encodeURIComponent(String(groupId || '').trim());
  const res = await groupsFetch(`/groups/${id}/kick-member`, {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });
  forgetMyGroupsCache();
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

export const openGroupStream = ({ onItem, onRead, onReact, onGone, onPin, onWrite, onAdmins, onMembers, onReconnect }) => {
  const source = new EventSource(`${API_BASE_URL}/groups/stream`, { withCredentials: true });
  let opened = false;
  source.onopen = () => {
    if (opened) onReconnect?.();
    opened = true;
  };
  source.addEventListener('group', (event) => {
    try {
      const item = JSON.parse(event.data);
      if (item?.id && item?.groupId) onItem?.(item);
    } catch {
      /* Buzilgan qator tushib qoladi. */
    }
  });
  source.addEventListener('group-read', (event) => {
    try {
      const item = JSON.parse(event.data);
      if (item?.groupId && item?.userId) onRead?.(item);
    } catch {
      /* Buzilgan qator tushib qoladi. */
    }
  });
  source.addEventListener('group-react', (event) => {
    try {
      const item = JSON.parse(event.data);
      if (item?.id && item?.groupId && item?.userId) onReact?.(item);
    } catch {
      /* Buzilgan qator tushib qoladi. */
    }
  });
  source.addEventListener('group-gone', (event) => {
    try {
      const item = JSON.parse(event.data);
      if (item?.id && item?.groupId) onGone?.(item);
    } catch {
      /* Buzilgan qator tushib qoladi. */
    }
  });
  source.addEventListener('group-pin', (event) => {
    try {
      const item = JSON.parse(event.data);
      if (item?.id && item?.groupId) onPin?.(item);
    } catch {
      /* Buzilgan qator tushib qoladi. */
    }
  });
  source.addEventListener('group-write', (event) => {
    try {
      const item = JSON.parse(event.data);
      if (item?.groupId && item?.userId) onWrite?.(item);
    } catch {
      /* Buzilgan qator tushib qoladi. */
    }
  });
  source.addEventListener('group-admins', (event) => {
    try {
      const item = JSON.parse(event.data);
      if (item?.groupId) onAdmins?.(item);
    } catch {
      /* Buzilgan qator tushib qoladi. */
    }
  });
  source.addEventListener('group-members', (event) => {
    try {
      const item = JSON.parse(event.data);
      if (item?.groupId) onMembers?.(item);
    } catch {
      /* Buzilgan qator tushib qoladi. */
    }
  });
  return () => source.close();
};
