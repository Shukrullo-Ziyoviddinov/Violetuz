import { sendChatMessage, sendChatClips, sendChatGroupShare } from '../../../api/messagesApi';
import { sendGroupMessageRequest, sendGroupVoiceRequest } from '../../../api/groupsApi';
import { sendVoiceMessage } from './Microphone/voiceApi';
import { clipCards } from './ChatClipFan';
import { chatGifUrls, gifId } from './chatGifs';
import { stickerId } from './chatStickers';
import { readChatVoiceFile } from './chatVideoFile';

export const GROUP_SHARE_PREFIX = 'g:';

export const groupSharePickId = (id) => `${GROUP_SHARE_PREFIX}${String(id || '').trim()}`;

/** SMS yuborishdagi kabi: avval guruhlar, keyin userlar. */
export const sharePeopleList = ({
  groups = [],
  following = [],
  selfId = '',
  skipGroupId = '',
} = {}) => {
  const me = String(selfId || '').trim();
  const skip = String(skipGroupId || '').trim().toLowerCase();
  const groupRows = (Array.isArray(groups) ? groups : [])
    .filter((row) => row?.id && String(row.id).toLowerCase() !== skip)
    .map((row) => {
      const name = String(row.name || '').trim();
      if (!name) return null;
      return {
        id: groupSharePickId(row.id),
        name,
        avatar: String(row.avatar || '').trim(),
        username: String(row.username || '').trim(),
        kind: 'group',
      };
    })
    .filter(Boolean);
  const userRows = (Array.isArray(following) ? following : [])
    .filter((row) => row?.type === 'user' && row.id != null && String(row.id) !== me)
    .map((row) => {
      const snap = row.snapshot && typeof row.snapshot === 'object' ? row.snapshot : {};
      const name = String(snap.name || '').trim();
      if (!name) return null;
      return {
        id: String(row.id),
        name,
        avatar: String(snap.avatar || '').trim(),
        username: String(snap.username || '').trim(),
        kind: 'user',
      };
    })
    .filter(Boolean);
  return [...groupRows, ...userRows];
};

const remoteHttp = (value) => {
  const url = String(value || '').trim();
  return url && /^https?:\/\//i.test(url) ? url : '';
};

const shareTargetOf = (key) => {
  const raw = String(key || '').trim();
  if (raw.startsWith(GROUP_SHARE_PREFIX)) {
    return { kind: 'group', id: raw.slice(GROUP_SHARE_PREFIX.length) };
  }
  return { kind: 'user', id: raw };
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
  if (media.animationId) return sendChatMessage(id, '', null, media.animationId);
  if (media.voiceUrl) {
    return sendChatMessage(id, '', null, '', '', null, null, {
      url: media.voiceUrl,
      duration: Number(item.voice?.duration) || 0,
    });
  }
  if (media.voiceBlob) return sendVoiceMessage(id, media.voiceBlob, `fwd-${Date.now()}-${id}`);
  if (media.groupShare) return sendChatGroupShare(id, media.groupShare);
  return sendChatMessage(id, media.text);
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
  if (media.animationId) return sendGroupMessageRequest(id, { animationId: media.animationId, animated: true });
  if (media.voiceBlob) return sendGroupVoiceRequest(id, media.voiceBlob, `fwd-${Date.now()}-${id}`);
  if (media.groupShare) return sendGroupMessageRequest(id, { groupShare: media.groupShare });
  return sendGroupMessageRequest(id, { text: media.text });
};

export const forwardHoldItem = async (item, keys) => {
  const list = (Array.isArray(keys) ? keys : []).map((id) => String(id || '').trim()).filter(Boolean);
  if (!list.length || !item) return;
  const photos = (Array.isArray(item.photos) ? item.photos : []).map((url) => remoteHttp(url?.url || url)).filter(Boolean);
  const clips = clipCards(item.clips).filter((clip) => remoteHttp(clip.url) && (remoteHttp(clip.poster) || clip.poster));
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
  const voiceUrl = remoteHttp(item.voice?.url);
  let voiceBlob = item.voice?.blob || null;
  if (!voiceBlob && item.voice?.duration) {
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
  };
  await Promise.all(list.map((key) => {
    const target = shareTargetOf(key);
    if (!target.id) return null;
    return target.kind === 'group'
      ? sendToGroup(target.id, item, media)
      : sendToUser(target.id, item, media);
  }));
};

export const shareGroupInviteToPeople = async (card, keys, skipGroupId = '') => {
  const slug = String(card?.slug || '').trim().replace(/^@+/, '');
  const id = String(card?.id || '').trim();
  if (!slug && !id) return;
  const skip = String(skipGroupId || '').trim().toLowerCase();
  await forwardHoldItem({
    groupShare: {
      id,
      slug,
      name: String(card?.name || '').trim(),
      avatar: String(card?.avatar || '').trim(),
      memberCount: Number(card?.memberCount) || 0,
    },
  }, keys.filter((key) => {
    const target = shareTargetOf(key);
    if (!target.id) return false;
    if (target.kind === 'group' && skip && target.id.toLowerCase() === skip) return false;
    return true;
  }));
};
