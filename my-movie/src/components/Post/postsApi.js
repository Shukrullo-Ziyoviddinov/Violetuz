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
