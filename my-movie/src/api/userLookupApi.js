import { resolveApiBaseUrl } from './apiBase';

const API_BASE_URL = resolveApiBaseUrl();

export const fetchUserLookup = async (query, signal) => {
  const q = String(query || '').trim();
  if (!q) return [];

  const response = await fetch(`${API_BASE_URL}/users/lookup?q=${encodeURIComponent(q)}`, {
    credentials: 'include',
    signal,
  });

  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok || body?.success === false) {
    const error = new Error(body?.message || 'User lookup failed');
    error.status = response.status;
    throw error;
  }
  const users = body?.data?.users;
  return Array.isArray(users) ? users : [];
};
