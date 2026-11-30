import { resolveApiBaseUrl } from '../../../../api/apiBase';

export async function sendVoiceMessage(userId, blob, draftId, replyId, signal) {
  const base = resolveApiBaseUrl() + '/messages/with/' + encodeURIComponent(userId);
  const query = replyId ? '?' + new URLSearchParams({ replyTo: replyId }) : '';
  const response = await fetch(base + '/voice/' + encodeURIComponent(draftId) + query, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'audio/wav' },
    body: blob,
    signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.data?.id) {
    const error = new Error(result?.message || 'Ovozli xabar yuborilmadi');
    error.status = response.status;
    throw error;
  }
  return result.data;
}

