import { resolveApiBaseUrl } from '../../api/apiBase';

const API_BASE_URL = resolveApiBaseUrl();

export const fetchPostsByChannel = async (channelId) => {
  const id = String(channelId || '').trim();
  if (!id) return [];

  const res = await fetch(`${API_BASE_URL}/posts?channelId=${encodeURIComponent(id)}`, {
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error(`Posts API error: ${res.status}`);
  }
  const payload = await res.json();
  return Array.isArray(payload?.data) ? payload.data : [];
};

export const fetchChannelPostsWindow = async ({
  channelId,
  offset = 0,
  limit = 6,
  signal,
} = {}) => {
  const id = String(channelId || '').trim();
  if (!id) return { items: [], nextOffset: 0, hasMore: false };

  const query = new URLSearchParams({
    channelId: id,
    offset: String(offset),
    limit: String(limit),
  });
  const res = await fetch(`${API_BASE_URL}/posts?${query}`, {
    credentials: 'include',
    signal,
  });
  if (!res.ok) {
    const error = new Error(`Posts API error: ${res.status}`);
    error.status = res.status;
    throw error;
  }
  const payload = await res.json();
  const page = payload?.data;
  if (!Array.isArray(page?.items) || !Number.isSafeInteger(page.nextOffset)) {
    throw new Error('Invalid channel posts window response');
  }
  return page;
};
