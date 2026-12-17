import { sendChatContentShare } from '../../../../api/messagesApi';
import { sendGroupMessageRequest } from '../../../../api/groupsApi';
import { shareTargetOf } from '../chatHoldShare';

export const shareContentToPeople = async (contentShare, keys) => {
  const kind = String(contentShare?.kind || '').trim();
  const id = String(contentShare?.id || '').trim();
  if (!kind || !id) throw new Error('Xabar yuborilmadi');
  const list = (Array.isArray(keys) ? keys : []).map((key) => String(key || '').trim()).filter(Boolean);
  if (!list.length) throw new Error('Xabar yuborilmadi');
  const genre = String(contentShare?.genre || '').trim();
  const payload = { kind, id, ...(genre ? { genre } : {}) };
  await Promise.all(list.map((key) => {
    const target = shareTargetOf(key);
    if (!target.id) throw new Error('Xabar yuborilmadi');
    if (target.kind === 'group') return sendGroupMessageRequest(target.id, { contentShare: payload });
    return sendChatContentShare(target.id, payload);
  }));
};
