import { resolveApiBaseUrl } from '../../../../api/apiBase';

const uploadErrors = {
  VOICE_BUCKET_CONFIG: 'Ovozli xabar uchun serverdagi R2 ombori sozlanmagan.',
  VOICE_BUCKET_MISSING: 'Ovozli xabar uchun sozlangan R2 bucket topilmadi.',
  VOICE_BUCKET_ACCESS: 'Serverda ovozli xabarlar R2 bucket’iga yozish ruxsati yo‘q.',
  VOICE_STORAGE_FAILED: 'R2 bilan bog‘lanib bo‘lmadi. Qayta urinib ko‘ring.',
  VOICE_ENCODER_FAILED: 'Server ovozni tayyorlay olmadi. Qayta urinib ko‘ring.',
};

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
    const error = new Error('Ovozli xabar yuborilmadi');
    const { status } = response;
    error.userMessage = uploadErrors[result?.details?.code] ||
      (status === 413 ? 'Yozuv yuklash limitidan oshdi. Qisqaroq yozuv yuboring.'
        : status === 404 && !result ? 'Serverda ovozli xabar yuborish yo‘li topilmadi.'
        : status >= 400 && status < 500 && result?.message ? result.message
        : 'Yuborilmadi. Qayta urinib ko‘ring.');
    throw error;
  }
  return result.data;
}

