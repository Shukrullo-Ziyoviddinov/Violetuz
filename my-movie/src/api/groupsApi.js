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

export const fetchMyGroups = async () => {
  const res = await groupsFetch('/groups');
  const data = await parseJson(res);
  const items = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
  return items.filter((item) => item && item.id);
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
