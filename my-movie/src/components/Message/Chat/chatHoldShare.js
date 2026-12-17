import { sendChatMessage, sendChatClips, sendChatGroupShare, sendChatContentShare } from '../../../api/messagesApi';
import { sendGroupMessageRequest, sendGroupVoiceRequest } from '../../../api/groupsApi';
import { sendVoiceMessage } from './Microphone/voiceApi';
import { chatGifUrls, gifId } from './chatGifs';
import { stickerId } from './chatStickers';
import { readChatVoiceFile } from './chatVideoFile';

export const GROUP_SHARE_PREFIX = 'g:';
export const CHANNEL_SHARE_PREFIX = 'c:';

export const groupSharePickId = (id) => `${GROUP_SHARE_PREFIX}${String(id || '').trim()}`;

export const channelSharePickId = (id) => `${CHANNEL_SHARE_PREFIX}${String(id || '').trim()}`;

/** Avval 1:1 chatlar, keyin guruh a’zolari, keyin guruhlar. */
export const sharePeopleList = ({
  groups = [],
  following = [],
  inbox = [],
  members = [],
  selfId = '',
  skipGroupId = '',
} = {}) => {
  const me = String(selfId || '').trim().toLowerCase();
  const skip = String(skipGroupId || '').trim().toLowerCase();
  const seen = new Set();
  const list = [];
  const push = (row) => {
    const id = String(row?.id || '').trim();
    const name = String(row?.name || '').trim();
    const key = id.toLowerCase();
    if (!id || !name || seen.has(key) || key === me) return;
    seen.add(key);
    list.push(row);
  };
  const pushUser = (row) => {
    const id = String(row?.id || '').trim();
    if (!id) return;
    push({
      id,
      name: String(row.name || '').trim(),
      avatar: String(row.avatar || '').trim(),
      username: String(row.username || '').trim(),
      kind: 'user',
    });
  };
  const pushChannel = (row) => {
    const id = String(row?.id || '').trim();
    const name = String(row?.name || '').trim();
    if (!id || !name) return;
    push({
      id: channelSharePickId(id),
      name,
      avatar: String(row.avatar || '').trim(),
      username: String(row.username || '').trim(),
      kind: 'channel',
    });
  };
  (Array.isArray(inbox) ? inbox : []).forEach((row) => {
    const peer = row?.peer || row;
    const kind = String(peer?.kind || '').trim();
    if (!peer?.id) return;
    if (kind === 'group') return;
    if (kind === 'channel') {
      pushChannel(peer);
      return;
    }
    pushUser(peer);
  });
  (Array.isArray(members) ? members : []).forEach((row) => pushUser(row));
  (Array.isArray(following) ? following : []).forEach((row) => {
    const snap = row.snapshot && typeof row.snapshot === 'object' ? row.snapshot : {};
    if (row?.type === 'channel' && row.id != null) {
      pushChannel({
        id: row.id,
        name: snap.name || row.name,
        avatar: snap.avatar || row.avatar,
        username: snap.username || row.username,
      });
      return;
    }
    if (row?.type !== 'user' || row.id == null) return;
    pushUser({
      id: row.id,
      name: snap.name || row.name,
      avatar: snap.avatar || row.avatar,
      username: snap.username || row.username,
    });
  });
  (Array.isArray(groups) ? groups : []).forEach((row) => {
    if (!row?.id || String(row.id).toLowerCase() === skip) return;
    const name = String(row.name || '').trim();
    if (!name) return;
    push({
      id: groupSharePickId(row.id),
      name,
      avatar: String(row.avatar || '').trim(),
      username: String(row.username || '').trim(),
      kind: 'group',
    });
  });
  return list;
};

const remoteHttp = (value) => {
  const url = String(value || '').trim();
  return url && /^https?:\/\//i.test(url) ? url : '';
};

export const shareTargetOf = (key) => {
  const raw = String(key || '').trim();
  if (raw.startsWith(GROUP_SHARE_PREFIX)) {
    return { kind: 'group', id: raw.slice(GROUP_SHARE_PREFIX.length) };
  }
  if (raw.startsWith(CHANNEL_SHARE_PREFIX)) {
    return { kind: 'channel', id: raw.slice(CHANNEL_SHARE_PREFIX.length) };
  }
  return { kind: 'user', id: raw };
};

const voiceDraftId = () => (
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
      const n = Math.floor(Math.random() * 16);
      return (ch === 'x' ? n : (n & 0x3) | 0x8).toString(16);
    })
);

const isWavBlob = (blob) => {
  const type = String(blob?.type || '').toLowerCase();
  return Boolean(blob) && (type.includes('wav') || type.includes('wave') || !type);
};

const sendToUser = (id, item, media) => {
  if (media.photos.length) return sendChatMessage(id, '', null, '', '', null, media.photos);
  if (media.clips.length) return sendChatClips(id, media.clips);
  if (media.videoUrl) {
    return sendChatMessage(id, '', null, '', '', {
      url: media.videoUrl,
      duration: Number(item.video?.duration) || 0,
      start: Number(item.video?.start) || 0,
      viewOnce: item.video?.viewOnce === true,
      ...(media.posterUrl ? { poster: media.posterUrl } : {}),
    });
  }
  if (media.gifFile) return sendChatMessage(id, '', null, '', media.gifFile);
  if (media.sticker) return sendChatMessage(id, '', null, '', '', null, null, null, media.sticker);
  if (media.animationId) return sendChatMessage(id, media.text || '', null, media.animationId);
  if (media.voiceUrl) {
    return sendChatMessage(id, '', null, '', '', null, null, {
      url: media.voiceUrl,
      duration: Number(item.voice?.duration) || 0,
    });
  }
  if (media.groupShare) return sendChatGroupShare(id, media.groupShare);
  if (media.contentShare) return sendChatContentShare(id, media.contentShare);
  if (media.voiceBlob && isWavBlob(media.voiceBlob)) {
    return sendVoiceMessage(id, media.voiceBlob, voiceDraftId());
  }
  return sendChatMessage(id, media.text, null, '', '', null, null, null, '', item.animated === true ? { animated: true } : null);
};

const sendToGroup = (id, item, media) => {
  if (media.photos.length) return sendGroupMessageRequest(id, { photos: media.photos });
  if (media.clips.length) return sendGroupMessageRequest(id, { clips: media.clips });
  if (media.videoUrl) {
    return sendGroupMessageRequest(id, {
      video: {
        url: media.videoUrl,
        duration: Number(item.video?.duration) || 0,
        start: Number(item.video?.start) || 0,
        viewOnce: item.video?.viewOnce === true,
        ...(media.posterUrl ? { poster: media.posterUrl } : {}),
      },
    });
  }
  if (media.gifFile) return sendGroupMessageRequest(id, { gif: media.gifFile });
  if (media.sticker) return sendGroupMessageRequest(id, { sticker: media.sticker });
  if (media.animationId) {
    return sendGroupMessageRequest(id, {
      text: media.text || '',
      animationId: media.animationId,
      animated: true,
    });
  }
  if (media.voiceUrl) {
    return sendGroupMessageRequest(id, {
      voice: {
        url: media.voiceUrl,
        duration: Number(item.voice?.duration) || 0,
      },
    });
  }
  if (media.groupShare) return sendGroupMessageRequest(id, { groupShare: media.groupShare });
  if (media.contentShare) return sendGroupMessageRequest(id, { contentShare: media.contentShare });
  if (media.voiceBlob && isWavBlob(media.voiceBlob)) {
    return sendGroupVoiceRequest(id, media.voiceBlob, voiceDraftId());
  }
  return sendGroupMessageRequest(id, {
    text: media.text,
    ...(item.animated === true ? { animated: true } : {}),
  });
};

export const forwardHoldItem = async (item, keys) => {
  const list = (Array.isArray(keys) ? keys : []).map((id) => String(id || '').trim()).filter(Boolean);
  if (!list.length || !item) {
    throw new Error('Xabar yuborilmadi');
  }
  const photos = (Array.isArray(item.photos) ? item.photos : []).map((url) => remoteHttp(url?.url || url)).filter(Boolean);
  const clips = (Array.isArray(item.clips) ? item.clips : [])
    .map((clip) => ({
      url: remoteHttp(clip?.url),
      poster: remoteHttp(clip?.poster),
      width: Number(clip?.width) || 0,
      height: Number(clip?.height) || 0,
      duration: Number(clip?.duration) || 0,
    }))
    .filter((clip) => clip.url && clip.poster);
  const videoUrl = remoteHttp(item.video?.url);
  const posterUrl = remoteHttp(item.video?.poster);
  const gifFile = gifId(item.gif) || String(item.gif || '').trim();
  const gifOk = Boolean(gifFile && (chatGifUrls(gifFile).length || gifFile));
  const sticker = stickerId(item.sticker);
  const animationId = String(item.animationId || '').trim();
  const text = String(item.text || '').trim();
  const groupShare = item.groupShare?.slug || item.groupShare?.id
    ? {
      id: String(item.groupShare.id || '').trim(),
      slug: String(item.groupShare.slug || '').trim(),
      name: String(item.groupShare.name || '').trim(),
      avatar: String(item.groupShare.avatar || '').trim(),
      memberCount: Number(item.groupShare.memberCount) || 0,
    }
    : null;
  const contentShare = item.contentShare?.kind && item.contentShare?.id
    ? { kind: String(item.contentShare.kind).trim(), id: String(item.contentShare.id).trim() }
    : null;
  const voiceUrl = remoteHttp(item.voice?.url);
  let voiceBlob = item.voice?.blob || null;
  if (!voiceUrl && !voiceBlob && item.voice?.duration) {
    voiceBlob = await readChatVoiceFile(item.id, item.voice?.url);
  }
  const media = {
    photos,
    clips,
    videoUrl,
    posterUrl,
    gifFile: gifOk ? gifFile : '',
    sticker,
    animationId,
    text,
    voiceUrl,
    voiceBlob,
    groupShare,
    contentShare,
  };
  const hasPayload = Boolean(
    media.photos.length
    || media.clips.length
    || media.videoUrl
    || media.gifFile
    || media.sticker
    || media.animationId
    || media.voiceUrl
    || (media.voiceBlob && isWavBlob(media.voiceBlob))
    || media.groupShare
    || media.contentShare
    || media.text
  );
  if (!hasPayload) throw new Error('Xabar yuborilmadi');
  await Promise.all(list.map((key) => {
    const target = shareTargetOf(key);
    if (!target.id) throw new Error('Xabar yuborilmadi');
    return target.kind === 'group'
      ? sendToGroup(target.id, item, media)
      : sendToUser(target.id, item, media);
  }));
};

export const shareGroupInviteToPeople = async (card, keys, skipGroupId = '') => {
  const slug = String(card?.slug || '').trim().replace(/^@+/, '');
  const id = String(card?.id || '').trim();
  if (!slug && !id) throw new Error('Xabar yuborilmadi');
  const skip = String(skipGroupId || '').trim().toLowerCase();
  const targets = keys.filter((key) => {
    const target = shareTargetOf(key);
    if (!target.id) return false;
    if (target.kind === 'group' && skip && target.id.toLowerCase() === skip) return false;
    return true;
  });
  if (!targets.length) throw new Error('Xabar yuborilmadi');
  await forwardHoldItem({
    groupShare: {
      id,
      slug,
      name: String(card?.name || '').trim(),
      avatar: String(card?.avatar || '').trim(),
      memberCount: Number(card?.memberCount) || 0,
    },
  }, targets);
};
