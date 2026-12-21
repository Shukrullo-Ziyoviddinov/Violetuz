import { resolveApiBaseUrl } from './apiBase';

const API_BASE_URL = resolveApiBaseUrl();

const parseJson = async (response) => {
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok || body?.success === false) {
    const err = new Error(body?.message || 'Message request failed');
    err.status = response.status;
    throw err;
  }
  return body?.data ?? body;
};

export const fetchMessageSelf = async () => {
  const response = await fetch(`${API_BASE_URL}/messages/me`, {
    credentials: 'include',
  });
  return parseJson(response);
};

export const fetchMessageSearchHistory = async () => {
  const response = await fetch(`${API_BASE_URL}/messages/search-history`, {
    credentials: 'include',
  });
  return parseJson(response);
};

export const saveMessageSearchHistory = async (item) => {
  const response = await fetch(`${API_BASE_URL}/messages/search-history`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      kind: item?.kind,
      id: item?.id,
      name: item?.name || '',
      username: item?.username || '',
      avatar: item?.avatar || '',
    }),
  });
  return parseJson(response);
};

export const removeMessageSearchHistory = async (item) => {
  const response = await fetch(`${API_BASE_URL}/messages/search-history`, {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      kind: item?.kind,
      id: item?.id,
    }),
  });
  return parseJson(response);
};

export const clearMessageSearchHistory = async () => {
  const response = await fetch(`${API_BASE_URL}/messages/search-history/all`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseJson(response);
};

export const searchMessagePeople = async (query, lang = 'uz') => {
  const q = String(query || '').trim();
  const response = await fetch(
    `${API_BASE_URL}/messages/search?q=${encodeURIComponent(q)}&lang=${encodeURIComponent(lang)}`,
    { credentials: 'include' }
  );
  return parseJson(response);
};

export const fetchChatInbox = async () => {
  const response = await fetch(`${API_BASE_URL}/messages/inbox`, {
    credentials: 'include',
  });
  return parseJson(response);
};

export const sendChatMessage = async (userId, text, replyTo = null, animationId = '', gif = '', video = null, photos = null, voice = null, sticker = '', extras = null) => {
  const id = String(animationId || '').trim();
  const gifFile = String(gif || '').trim();
  const stickerFile = String(sticker || '').trim();
  const loopAnim = extras && typeof extras === 'object' && extras.animated === true;
  const videoUrl = String(video?.url || '').trim();
  const voiceUrl = String(voice?.url || '').trim();
  const photoList = (Array.isArray(photos) ? photos : [])
    .map((item) => String(item?.url || item || '').trim())
    .filter(Boolean);
  const response = await fetch(`${API_BASE_URL}/messages/with/${encodeURIComponent(userId)}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      ...(id ? { animationId: id, animated: true } : loopAnim ? { animated: true } : {}),
      ...(gifFile ? { gif: gifFile } : {}),
      ...(stickerFile ? { sticker: stickerFile } : {}),
      ...(photoList.length ? { photos: photoList } : {}),
      ...(videoUrl ? {
        video: {
          url: videoUrl,
          duration: Number(video.duration) || 0,
          start: Number(video.start) || 0,
          viewOnce: video.viewOnce === true,
          ...(video.poster ? { poster: String(video.poster) } : {}),
        },
      } : {}),
      ...(voiceUrl ? {
        voice: {
          url: voiceUrl,
          duration: Number(voice.duration) || 0,
        },
      } : {}),
      ...(replyTo?.id ? { replyTo: { id: String(replyTo.id) } } : {}),
    }),
  });
  return parseJson(response);
};

export const sendChatGroupShare = async (userId, groupShare) => {
  const response = await fetch(`${API_BASE_URL}/messages/with/${encodeURIComponent(userId)}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: '', groupShare }),
  });
  return parseJson(response);
};

export const sendChatContentShare = async (userId, contentShare) => {
  const response = await fetch(`${API_BASE_URL}/messages/with/${encodeURIComponent(userId)}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: '', contentShare }),
  });
  return parseJson(response);
};

export const sendChatClips = async (userId, clips) => {
  const list = (Array.isArray(clips) ? clips : [])
    .map((item) => ({
      url: String(item?.url || '').trim(),
      poster: String(item?.poster || '').trim(),
      width: Math.round(Number(item?.width) || 0),
      height: Math.round(Number(item?.height) || 0),
      duration: Number(item?.duration) || 0,
    }))
    .filter((item) => item.url && item.poster);
  const response = await fetch(`${API_BASE_URL}/messages/with/${encodeURIComponent(userId)}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: '', clips: list }),
  });
  return parseJson(response);
};

export const fetchChatBackgrounds = async () => {
  const response = await fetch(`${API_BASE_URL}/messages/backgrounds`, {
    credentials: 'include',
  });
  return parseJson(response);
};

export const fetchMyChatBackground = async () => {
  const response = await fetch(`${API_BASE_URL}/messages/background`, {
    credentials: 'include',
  });
  return parseJson(response);
};

export const saveChatBackground = async (backgroundId) => {
  const response = await fetch(`${API_BASE_URL}/messages/background`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ backgroundId }),
  });
  return parseJson(response);
};

export const editChatMessage = async (messageId, text, quoteText) => {
  const response = await fetch(`${API_BASE_URL}/messages/${encodeURIComponent(messageId)}/edit`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      ...(typeof quoteText === 'string' ? { quoteText } : {}),
    }),
  });
  return parseJson(response);
};

export const viewChatVideo = async (messageId) => {
  const response = await fetch(`${API_BASE_URL}/messages/${encodeURIComponent(messageId)}/view`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  return parseJson(response);
};

export const fetchBlockedUserIds = async (signal) => {
  const response = await fetch(`${API_BASE_URL}/messages/blocks`, {
    credentials: 'include',
    signal,
  });
  const data = await parseJson(response);
  return Array.isArray(data?.ids) ? data.ids : [];
};

export const blockChatUser = async (userId) => {
  const response = await fetch(`${API_BASE_URL}/messages/with/${encodeURIComponent(userId)}/block`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  return parseJson(response);
};

export const unblockChatUser = async (userId) => {
  const response = await fetch(`${API_BASE_URL}/messages/with/${encodeURIComponent(userId)}/unblock`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  return parseJson(response);
};

export const pinInboxThread = async (userId, pinned = true) => {
  const response = await fetch(`${API_BASE_URL}/messages/with/${encodeURIComponent(userId)}/pin-inbox`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pinned: pinned !== false }),
  });
  return parseJson(response);
};

export const hideChatThread = async (userId, forPeer = false) => {
  const response = await fetch(`${API_BASE_URL}/messages/with/${encodeURIComponent(userId)}/hide-thread`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ forPeer: forPeer === true }),
  });
  return parseJson(response);
};

export const deleteChatMessage = async (messageId, forPeer = false) => {
  const response = await fetch(`${API_BASE_URL}/messages/${encodeURIComponent(messageId)}/hide`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ forPeer: forPeer === true }),
  });
  return parseJson(response);
};

export const fetchChatThread = async (userId) => {
  const response = await fetch(`${API_BASE_URL}/messages/with/${encodeURIComponent(userId)}`, {
    credentials: 'include',
  });
  return parseJson(response);
};

export const signalChatTyping = async (userId, typing) => {
  const response = await fetch(`${API_BASE_URL}/messages/with/${encodeURIComponent(userId)}/typing`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ typing: typing === true }),
  });
  return parseJson(response);
};

export const pinChatMessage = async (messageId, forPeer = false) => {
  const response = await fetch(`${API_BASE_URL}/messages/${encodeURIComponent(messageId)}/pin`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ forPeer: forPeer === true }),
  });
  return parseJson(response);
};

export const unpinChatMessage = async (messageId) => {
  const response = await fetch(`${API_BASE_URL}/messages/${encodeURIComponent(messageId)}/unpin`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  return parseJson(response);
};

export const reactChatMessage = async (messageId, emoji, emojiId = '') => {
  const response = await fetch(`${API_BASE_URL}/messages/${encodeURIComponent(messageId)}/react`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      emoji: String(emoji || ''),
      ...(emojiId ? { emojiId: String(emojiId) } : {}),
    }),
  });
  return parseJson(response);
};

export const openChatStream = ({ onItem, onTyping, onRead, onDelete, onEdit, onPin, onReact, onReconnect, onThreadGone, onBlock }) => {
  const source = new EventSource(`${API_BASE_URL}/messages/stream`, { withCredentials: true });
  let opened = false;
  source.onopen = () => {
    if (opened) onReconnect?.();
    opened = true;
  };
  source.addEventListener('chat', (event) => {
    try {
      const item = JSON.parse(event.data);
      if (item?.id) onItem?.(item);
    } catch {
      // Buzilgan qator tushib qoladi, ulanish ochiq qoladi.
    }
  });
  source.addEventListener('typing', (event) => {
    try {
      const item = JSON.parse(event.data);
      if (item?.userId) onTyping?.(item);
    } catch {
      // Buzilgan qator tushib qoladi, ulanish ochiq qoladi.
    }
  });
  source.addEventListener('edit', (event) => {
    try {
      const item = JSON.parse(event.data);
      if (item?.id) onEdit?.(item);
    } catch {
      // Buzilgan qator tushib qoladi, ulanish ochiq qoladi.
    }
  });
  source.addEventListener('pin', (event) => {
    try {
      const item = JSON.parse(event.data);
      if (item?.id) onPin?.(item);
    } catch {
      // Buzilgan qator tushib qoladi, ulanish ochiq qoladi.
    }
  });
  source.addEventListener('react', (event) => {
    try {
      const item = JSON.parse(event.data);
      if (item?.id) onReact?.(item);
    } catch {
      // Buzilgan qator tushib qoladi, ulanish ochiq qoladi.
    }
  });
  source.addEventListener('delete', (event) => {
    try {
      const item = JSON.parse(event.data);
      if (item?.id) onDelete?.(item);
    } catch {
      // Buzilgan qator tushib qoladi, ulanish ochiq qoladi.
    }
  });
  source.addEventListener('block', (event) => {
    try {
      const item = JSON.parse(event.data);
      if (item?.userId) onBlock?.(item);
    } catch {
      // Buzilgan qator tushib qoladi, ulanish ochiq qoladi.
    }
  });
  source.addEventListener('threadGone', (event) => {
    try {
      const item = JSON.parse(event.data);
      if (item?.peerId) onThreadGone?.(item);
    } catch {
      // Buzilgan qator tushib qoladi, ulanish ochiq qoladi.
    }
  });
  source.addEventListener('read', (event) => {
    try {
      const item = JSON.parse(event.data);
      if (item?.userId && item?.readAt) onRead?.(item);
    } catch {
      // Buzilgan qator tushib qoladi, ulanish ochiq qoladi.
    }
  });
  return () => source.close();
};
