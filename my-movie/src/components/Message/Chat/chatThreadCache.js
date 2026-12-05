import { fetchChatThread } from '../../../api/messagesApi';

const CACHE_LIMIT = 24;
const threadCache = new Map();
const inflight = new Map();
let cacheOwner = '';

export const threadKeyOf = (id) => String(id || '').trim().toLowerCase();

const entryKey = (meId, peerId) => {
  const me = threadKeyOf(meId);
  const peer = threadKeyOf(peerId);
  if (!me || !peer) return '';
  return `${me}:${peer}`;
};

export const clearThreadCache = () => {
  threadCache.clear();
  inflight.clear();
  cacheOwner = '';
};

const adoptOwner = (meId) => {
  const me = threadKeyOf(meId);
  if (!me) return '';
  if (cacheOwner && cacheOwner !== me) {
    threadCache.clear();
    inflight.clear();
  }
  cacheOwner = me;
  return me;
};

const putCache = (key, payload) => {
  if (!key || !payload) return;
  if (threadCache.has(key)) threadCache.delete(key);
  threadCache.set(key, payload);
  while (threadCache.size > CACHE_LIMIT) {
    const oldest = threadCache.keys().next().value;
    threadCache.delete(oldest);
  }
};

export const readThread = (peerId, meId) => {
  const key = entryKey(meId, peerId);
  if (!key || threadKeyOf(meId) !== cacheOwner) return null;
  return threadCache.get(key) || null;
};

export const rememberThread = (peerId, meId, payload) => {
  const me = adoptOwner(meId);
  const key = entryKey(me, peerId);
  putCache(key, payload);
};

const cacheFromApi = (peerId, meId, data) => {
  rememberThread(peerId, meId, {
    peer: data?.peer || null,
    messages: Array.isArray(data?.messages) ? data.messages : [],
    pins: Array.isArray(data?.pins) ? data.pins : [],
    blockedMe: data?.blockedMe === true,
    blockedByMe: data?.blockedByMe === true,
  });
};

export const loadChatThread = (peerId, meId) => {
  const peer = threadKeyOf(peerId);
  if (!peer) return Promise.resolve(null);
  const me = adoptOwner(meId);
  const key = me ? `${me}:${peer}` : `?:${peer}`;
  const pending = inflight.get(key);
  if (pending) return pending;
  const request = fetchChatThread(peerId)
    .then((data) => {
      if (me && cacheOwner === me) cacheFromApi(peerId, me, data);
      return data;
    })
    .finally(() => {
      if (inflight.get(key) === request) inflight.delete(key);
    });
  inflight.set(key, request);
  return request;
};

export const prefetchChatThread = (peerId, meId) => {
  loadChatThread(peerId, meId).catch(() => {});
};
