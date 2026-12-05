import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../context/AuthContext';
import { fetchMyChatBackground, openChatStream, sendChatMessage, sendChatClips, signalChatTyping, deleteChatMessage, hideChatThread, editChatMessage, pinChatMessage, unpinChatMessage, reactChatMessage, viewChatVideo, blockChatUser, unblockChatUser } from '../../../api/messagesApi';
import { requestPresign, putFileToR2, deleteUpload, downloadRemoteFile } from '../../../api/uploadsApi';
import { unwatchPresence, watchPresence } from '../../../api/presenceApi';
import { getDominantColor } from '../../../utils/dominantColor';
import {
  DEFAULT_CHAT_BG,
  readWallpaper,
  rememberWallpaperColor,
  warmWallpaper,
  writeWallpaper,
} from './chatWallpaper';
import { clearThreadCache, loadChatThread, readThread, rememberThread } from './chatThreadCache';
import { bubbleVars, readBubbleChoice } from './chatBubbles';
import { readTextChoice, textLookClass, textVars } from './chatTextFont';
import { rememberEmoji } from './chatEmojis';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import ChatHeader from './ChatHeader';
import ChatThread, { revealRepliedMessage } from './ChatThread';
import ChatComposer from './ChatComposer';
import { sendVoiceMessage } from './Microphone/voiceApi';
import ChatMessageHold from './ChatMessageHold';
import ChatReactionModal from './ChatReactionModal';
import ChatDeleteMessageModal from './ChatDeleteMessageModal';
import ChatBlockModal from './ChatBlockModal';
import ChatPinMessageModal from './ChatPinMessageModal';
import ChatPinnedBar from './ChatPinnedBar';
import ChatSettingsModal from './ChatSettingsModal';
import ChatMuteModal from './ChatMuteModal';
import ChatMediaModal from './ChatMediaModal';
import ChatVideoRecorder from './ChatVideoRecorder';
import ChatVideoPlayer from './ChatVideoPlayer';
import ChatPhotoViewer from './ChatPhotoViewer';
import ChatClipViewer from './ChatClipViewer';
import { chatGifUrls, gifByFile, setChatGifCdn } from './chatGifs';
import { setChatStickerCdn, stickerByFile, stickerId } from './chatStickers';
import { shatterElement, SHATTER_MS } from './chatShatter';
import { saveChatVideoFile, readChatVideoFile, dropChatVideoFile, captureChatPoster, readChatVideoStill, saveChatVideoStill, dropChatVideoStill, frameLooksBlank, stillWasMissed, rememberStillMiss, captureRemoteStill, dropChatVoiceFile, saveChatVoiceFile, readChatVoiceFile, saveChatPhotoFiles, readChatPhotoFiles, dropChatPhotoFiles, saveChatClipFiles, readChatClipFiles, dropChatClipFiles } from './chatVideoFile';
import { deliverChatClips, retryChatClip, savedClipKey } from './chatClipSend';
import { clipCards } from './ChatClipFan';
import './Chat.css';

const HEADER_FALLBACK = { r: 20, g: 16, b: 31 };
const seedPeerOf = (peer, userId) => {
  const id = String(peer?.id || '').trim().toLowerCase();
  const want = String(userId || '').trim().toLowerCase();
  if (!id || !want || id !== want) return null;
  return peer;
};
const HEADER_ALPHA = 0.8;
const HEADER_PILL_ALPHA = 0.92;
const HEADER_SHADOW_ALPHA = 0.34;

const sameId = (left, right) => String(left || '').trim().toLowerCase() === String(right || '').trim().toLowerCase();

const remoteHttp = (value) => {
  const url = String(value || '').trim();
  return url && /^https?:\/\//i.test(url) ? url : '';
};

const viewableClips = (item) => {
  const cards = clipCards(item?.clips);
  const local = Array.isArray(item?.clipLocal) ? item.clipLocal : [];
  return cards.map((clip, index) => ({
    ...clip,
    url: String(local[index] || '').trim() || clip.url,
  }));
};

const viewablePhotos = (item) => {
  const remote = (Array.isArray(item?.photos) ? item.photos : [])
    .map((url) => String(url || '').trim())
    .filter(Boolean);
  const local = Array.isArray(item?.photoLocal) ? item.photoLocal : [];
  if (!remote.length) return local.map((url) => String(url || '').trim()).filter(Boolean);
  return remote.map((url, index) => String(local[index] || '').trim() || url);
};

const replyOf = (item) => (item?.replyTo?.text ? item.replyTo : null);

const withKeptReply = (item, fallback) => {
  const primary = replyOf(item);
  const extra = replyOf(fallback);
  if (!primary) return extra ? { ...item, replyTo: extra } : item;
  if (primary.clips?.length || !extra?.clips?.length) return item;
  return { ...item, replyTo: { ...primary, clips: extra.clips } };
};

const withLocalVoice = (item, blob) => (
  item.voice?.duration && blob ? { ...item, voice: { ...item.voice, blob } } : item
);

const upsertMessage = (current, item) => {
  const index = current.findIndex((row) => row.id === item.id);
  if (index < 0) {
    const fresh = item.photos?.length && !item.photoLocal?.length ? { ...item, photoCaching: true } : item;
    return [...current, fresh];
  }
  const incomingReply = replyOf(item);
  const previousReply = replyOf(current[index]);
  const replyTo = incomingReply && previousReply?.clips?.length && !incomingReply.clips?.length
    ? { ...incomingReply, clips: previousReply.clips }
    : (incomingReply || previousReply);
  const animationId = item.animationId || current[index].animationId || '';
  const gif = item.gif || current[index].gif || '';
  const video = item.video?.url
    ? {
      ...item.video,
      ...(item.video.playback || current[index].video?.playback
        ? { playback: item.video.playback || current[index].video.playback }
        : {}),
      ...(item.video.still || current[index].video?.still
        ? { still: item.video.still || current[index].video.still }
        : {}),
    }
    : item.video;
  const next = current.slice();
  next[index] = {
    ...current[index],
    ...withLocalVoice(item, item.voice?.blob || current[index].voice?.blob),
    ...(current[index].readAt && !item.readAt ? { readAt: current[index].readAt } : {}),
    ...(video ? { video } : {}),
    replyTo,
    ...(animationId ? { animationId, animated: true } : {}),
    ...(gif ? { gif } : {}),
    ...((item.photoLocal?.length || current[index].photoLocal?.length) ? {
      photoLocal: item.photoLocal?.length ? item.photoLocal : current[index].photoLocal,
      photoCaching: false,
    } : item.photos?.length ? { photoCaching: true } : {}),
    ...((item.clipLocal?.length || current[index].clipLocal?.length) ? {
      clipLocal: item.clipLocal?.length ? item.clipLocal : current[index].clipLocal,
    } : {}),
  };
  return next;
};

const remotePhotoKey = (row) => (Array.isArray(row?.remotePhotos) ? row.remotePhotos : [])
  .map((item) => String(item || '').trim())
  .filter(Boolean)
  .join('|');

const savedPhotoKey = (row) => (Array.isArray(row?.photos) ? row.photos : [])
  .map((item) => String(item?.url || item || '').trim())
  .filter((url) => url && !url.startsWith('blob:'))
  .join('|');

const pendingMatch = (row, item) => {
  if (item.voice?.duration) return row.voiceMessageId === item.id;
  if ((Array.isArray(row.clips) && row.clips.length) || savedClipKey(item)) {
    const saved = savedClipKey(item);
    const local = String(row.remoteClipKey || '');
    return (row.status === 'sending' || row.status === 'failed') && Boolean(local) && local === saved && sameId(row.senderId, item.senderId);
  }
  const saved = savedPhotoKey(item);
  const local = remotePhotoKey(row);
  if (saved || local || (Array.isArray(row.photos) && row.photos.length)) {
    return row.status === 'sending' && Boolean(local) && local === saved && sameId(row.senderId, item.senderId);
  }
  if (row.sticker || item.sticker) {
    return row.status === 'sending' && row.sticker && row.sticker === item.sticker && sameId(row.senderId, item.senderId);
  }
  if (row.gif || item.gif) {
    return row.status === 'sending' && row.gif && row.gif === item.gif && sameId(row.senderId, item.senderId);
  }
  if (row.animationId || item.animationId) {
    return row.status === 'sending' && row.animationId && row.animationId === item.animationId && sameId(row.senderId, item.senderId);
  }
  return !row.voice && row.status === 'sending'
    && row.text === item.text && sameId(row.senderId, item.senderId);
};

const PHOTO_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
};

const preparePhotoFile = async (file) => {
  const type = String(file?.type || '').split(';')[0].trim().toLowerCase();
  if (PHOTO_TYPES[type]) {
    return file.type === type ? file : new File([file], file.name || `chat.${PHOTO_TYPES[type]}`, { type });
  }
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  bitmap.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!blob) throw new Error('Rasm o‘qilmadi');
  return new File([blob], 'chat.jpg', { type: 'image/jpeg' });
};

const dropMatchedPending = (rows, incoming) => {
  const left = [...rows];
  incoming.forEach((item) => {
    const index = left.findIndex((row) => pendingMatch(row, item));
    if (index >= 0) left.splice(index, 1);
  });
  return left;
};

const Chat = ({ userId }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { i18n } = useTranslation();
  const { isLoggedIn, authReady, profile } = useAuth();
  const lang = String(i18n.language || '').startsWith('ru') ? 'ru' : 'uz';
  const wallpaper = readWallpaper();
  const meId = String(profile?.id || '').trim();
  const seedPeerId = String(location.state?.peer?.id || '');
  const [peer, setPeer] = useState(() => {
    const cached = readThread(userId, meId);
    return cached?.peer || seedPeerOf(location.state?.peer, userId);
  });
  const [messages, setMessages] = useState(() => {
    const cached = readThread(userId, meId);
    return Array.isArray(cached?.messages) ? cached.messages : [];
  });
  const [ready, setReady] = useState(() => Boolean(readThread(userId, meId)));
  const [backgroundImage, setBackgroundImage] = useState(wallpaper.image || DEFAULT_CHAT_BG);
  const [headerColor, setHeaderColor] = useState(wallpaper.color);
  const [bubbles, setBubbles] = useState(readBubbleChoice);
  const [textChoice, setTextChoice] = useState(readTextChoice);
  const [peerTyping, setPeerTyping] = useState(false);
  const [peerOnline, setPeerOnline] = useState(false);
  const [pending, setPending] = useState([]);
  const [replyTarget, setReplyTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [pins, setPins] = useState(() => {
    const cached = readThread(userId, meId);
    return Array.isArray(cached?.pins) ? cached.pins : [];
  });
  const [hold, setHold] = useState(null);
  const [reactionOpen, setReactionOpen] = useState(false);
  const [videoEmojiOpen, setVideoEmojiOpen] = useState(false);
  const [videoBurst, setVideoBurst] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [photoDeleteOpen, setPhotoDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [threadDeleteOpen, setThreadDeleteOpen] = useState(false);
  const [threadDeleteBusy, setThreadDeleteBusy] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [blockedMe, setBlockedMe] = useState(() => readThread(userId, meId)?.blockedMe === true);
  const [blockedByMe, setBlockedByMe] = useState(() => readThread(userId, meId)?.blockedByMe === true);
  const [pinOpen, setPinOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [playing, setPlaying] = useState(null);
  const [photoView, setPhotoView] = useState(null);
  const [clipView, setClipView] = useState(null);
  const [clipDeleteOpen, setClipDeleteOpen] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const [showMute, setShowMute] = useState(false);
  const [muteClosing, setMuteClosing] = useState(false);
  const [showMedia, setShowMedia] = useState(false);
  const [mediaClosing, setMediaClosing] = useState(false);
  const [showChatSettings, setShowChatSettings] = useState(false);
  const [chatSettingsExiting, setChatSettingsExiting] = useState(false);
  const [chatSettingsNested, setChatSettingsNested] = useState(false);
  const closeChatColorRef = useRef(null);
  const loadToken = useRef(0);
  const typingIdleRef = useRef(null);
  const typingSentRef = useRef(false);
  const typingPingRef = useRef(0);
  const localSeq = useRef(0);
  const chatRef = useRef(null);
  const pendingRef = useRef(pending);
  const messagesRef = useRef(messages);
  const videoUploadsRef = useRef(new Map());
  const photoFilesRef = useRef(new Map());
  const photoBusyRef = useRef(new Set());
  const photoSendFilesRef = useRef(new Map());
  const voiceUploadsRef = useRef(new Map());
  const voiceFilesRef = useRef(new Map());
  const videoFetchesRef = useRef(new Set());
  const videoHydrateRef = useRef(new Set());
  const photoHydrateRef = useRef(new Set());
  const clipHydrateRef = useRef(new Set());
  const clipSendFilesRef = useRef(new Map());
  const repliesRef = useRef(new Map());
  const holdRef = useRef(null);
  const holdUiRef = useRef(null);
  const photoUiRef = useRef(null);
  const reactionUiRef = useRef(null);
  const closeHoldRef = useRef(() => {});
  const dismissHoldRef = useRef(() => {});
  const flyMessageAwayRef = useRef(() => {});
  const flyQuotesAwayRef = useRef(() => {});
  pendingRef.current = pending;
  messagesRef.current = messages;
  const paintEditRef = useRef(() => {});
  holdRef.current = hold;

  const closeHoldUi = () => {
    setHold(null);
    setReactionOpen(false);
    setDeleteOpen(false);
    setDeleteBusy(false);
    setPinOpen(false);
    setPinBusy(false);
  };

  dismissHoldRef.current = (after) => {
    if (holdUiRef.current?.close) {
      holdUiRef.current.close(after);
      return;
    }
    after?.();
  };

  const { releaseAll } = useModalHardwareBack({
    historyKey: 'violetChatHold',
    isOpen: Boolean(hold),
    hasNested: reactionOpen || deleteOpen || pinOpen,
    onNestedBack: () => {
      if (reactionUiRef.current?.close) {
        reactionUiRef.current.close();
        return;
      }
      if (pinOpen) {
        setPinOpen(false);
        return;
      }
      setReactionOpen(false);
      setDeleteOpen(false);
    },
    onCloseFromHardware: () => dismissHoldRef.current(closeHoldUi),
  });
  closeHoldRef.current = () => dismissHoldRef.current(releaseAll);

  const { releaseAll: releaseChatSettings } = useModalHardwareBack({
    historyKey: 'violetChatSettings',
    isOpen: showChatSettings,
    hasNested: chatSettingsNested,
    onNestedBack: () => closeChatColorRef.current?.(),
    onCloseFromHardware: () => {
      if (window.innerWidth > 768) {
        setChatSettingsExiting(false);
        setChatSettingsNested(false);
        setShowChatSettings(false);
        return;
      }
      setChatSettingsExiting(true);
    },
  });

  const { releaseAll: releaseMute } = useModalHardwareBack({
    historyKey: 'violetChatMute',
    isOpen: showMute,
    onCloseFromHardware: () => setMuteClosing(true),
  });

  const { releaseAll: releaseMedia } = useModalHardwareBack({
    historyKey: 'violetChatMedia',
    isOpen: showMedia,
    onCloseFromHardware: () => setMediaClosing(true),
  });

  const { releaseAll: releaseThreadDelete, abandonHistory: abandonThreadDelete } = useModalHardwareBack({
    historyKey: 'violetChatDeleteThread',
    isOpen: threadDeleteOpen,
    onCloseFromHardware: () => {
      if (threadDeleteBusy) return;
      setThreadDeleteOpen(false);
    },
  });

  const leaveDeletedThread = useCallback(() => {
    forgetThreadLocal([...messagesRef.current, ...pendingRef.current]);
    abandonThreadDelete();
    setThreadDeleteOpen(false);
    setThreadDeleteBusy(false);
    const goInbox = () => navigate('/messages', { replace: true });
    if (window.history.state?.violetChatDeleteThread) {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        window.removeEventListener('popstate', finish);
        goInbox();
      };
      window.addEventListener('popstate', finish);
      window.history.back();
      window.setTimeout(finish, 120);
      return;
    }
    goInbox();
  }, [abandonThreadDelete, navigate]);

  const rememberReply = (messageId, replyTo) => {
    if (messageId && replyTo?.text) repliesRef.current.set(messageId, replyTo);
  };

  const keepReply = (item, fallback = null) => {
    const shown = withKeptReply(item, fallback || { replyTo: repliesRef.current.get(item?.id) });
    rememberReply(shown.id, replyOf(shown));
    return shown;
  };

  const paintEdit = (payload) => {
    const id = String(payload?.id || '');
    const text = String(payload?.text || '');
    if (!id || !text) return;
    const related = Array.isArray(payload?.related) ? payload.related : [];
    const relatedText = (value) => {
      const hit = related.find((item) => sameId(item?.id, value));
      return hit ? String(hit.text || '') : '';
    };
    const quotePlain = (replyTo) => replyTo?.text && !replyTo.gif && !replyTo.animationId && replyTo.animated !== true;
    const mapRow = (row) => {
      let next = row;
      const relatedBody = relatedText(row.id);
      if (sameId(row.id, id)) {
        next = { ...next, text };
        if (Object.prototype.hasOwnProperty.call(payload, 'replyTo')) next = { ...next, replyTo: payload.replyTo || null };
      } else if (relatedBody) {
        next = { ...next, text: relatedBody };
      }
      if (quotePlain(next.replyTo)) {
        if (sameId(next.replyTo.id, id)) next = { ...next, replyTo: { ...next.replyTo, text } };
        const quotedBody = relatedText(next.replyTo.id);
        if (quotedBody) next = { ...next, replyTo: { ...next.replyTo, text: quotedBody } };
      }
      if (next.replyTo?.text) rememberReply(next.id, next.replyTo);
      return next;
    };
    repliesRef.current.forEach((value, key) => {
      if (!value) return;
      if (sameId(value.id, id)) repliesRef.current.set(key, { ...value, text });
      const quotedBody = relatedText(value.id);
      if (quotedBody) repliesRef.current.set(key, { ...value, text: quotedBody });
    });
    setMessages((current) => current.map(mapRow));
    setPending((current) => current.map(mapRow));
    setPins((current) => current.map((pin) => (
      sameId(pin.id, id) ? { ...pin, text } : pin
    )));
  };
  paintEditRef.current = paintEdit;

  useLayoutEffect(() => {
    const root = chatRef.current;
    if (!root) return undefined;
      const header = root.querySelector('.chat-header');
      const composer = root.querySelector('.chat-composer-wrap');
      const apply = () => {
        const typing = root.querySelector('.chat-typing');
        const pin = root.querySelector('.chat-pin');
        const pinSpace = pin ? pin.offsetHeight + 5 : 0;
        const top = (header?.offsetHeight || 0) + pinSpace;
        const bottom = (composer?.offsetHeight || 0) + (typing ? typing.offsetHeight + 12 : 0);
        root.style.setProperty('--chat-header-height', `${header?.offsetHeight || 0}px`);
        root.style.setProperty('--chat-overlay-top', `${top}px`);
        root.style.setProperty('--chat-overlay-bottom', `${bottom}px`);
    };
    apply();
    if (typeof ResizeObserver !== 'function') return undefined;
    const observer = new ResizeObserver(apply);
    if (header) observer.observe(header);
    if (composer) observer.observe(composer);
    const pin = root.querySelector('.chat-pin');
    if (pin) observer.observe(pin);
    return () => observer.disconnect();
  }, [peerTyping, pins.length]);

  const putVideoLocal = (key, patch, url) => {
    setMessages((current) => current.map((row) => {
      if (row.id !== key || !row.video?.url || row.video[patch]) {
        if (row.id === key && row.video?.[patch]) URL.revokeObjectURL(url);
        return row;
      }
      return { ...row, video: { ...row.video, [patch]: url } };
    }));
  };

  const attachSavedVideo = async (id) => {
    const key = String(id || '').trim();
    if (!key || videoHydrateRef.current.has(key)) return;
    videoHydrateRef.current.add(key);
    const blob = await readChatVideoFile(key);
    if (blob?.size) {
      putVideoLocal(key, 'playback', URL.createObjectURL(blob));
      return;
    }
    const savedStill = await readChatVideoStill(key);
    if (savedStill?.size && !(await frameLooksBlank(savedStill))) {
      putVideoLocal(key, 'still', URL.createObjectURL(savedStill));
      return;
    }
    if (savedStill?.size) dropChatVideoStill(key);
    const row = messagesRef.current.find((item) => item.id === key);
    const poster = String(row?.video?.poster || '');
    if (poster) {
      try {
        const response = await fetch(poster);
        const shot = response.ok ? await response.blob() : null;
        if (shot?.size && String(shot.type || '').startsWith('image/')) {
          await saveChatVideoStill(key, shot);
          putVideoLocal(key, 'still', URL.createObjectURL(shot));
        }
      } catch {
        /* Kadr manzili rasmda qoladi. */
      }
      return;
    }
    const remote = String(row?.video?.url || '');
    if (!remote || remote.startsWith('blob:') || stillWasMissed(key)) return;
    const shot = await captureRemoteStill(remote, row?.video?.start || 0);
    if (!shot?.size || await frameLooksBlank(shot)) {
      rememberStillMiss(key);
      return;
    }
    await saveChatVideoStill(key, shot);
    putVideoLocal(key, 'still', URL.createObjectURL(shot));
  };

  const putClipLocal = (id, urls) => {
    setMessages((current) => current.map((row) => {
      if (row.id !== id) return row;
      const previous = Array.isArray(row.clipLocal) ? row.clipLocal : [];
      if (previous.length === urls.length && previous.every((url, index) => url === urls[index])) return row;
      previous.forEach((url) => {
        if (!urls.includes(url) && String(url).startsWith('blob:')) URL.revokeObjectURL(url);
      });
      return { ...row, clipLocal: urls };
    }));
  };

  const forgetClipLocal = (item) => {
    const id = item?.id || item;
    const row = item && typeof item === 'object' ? item : messagesRef.current.find((entry) => entry.id === id);
    (row?.clipLocal || []).forEach((url) => {
      if (String(url).startsWith('blob:')) URL.revokeObjectURL(url);
    });
    clipHydrateRef.current.delete(id);
    void dropChatClipFiles(id);
  };

  const forgetThreadLocal = (rows) => {
    (Array.isArray(rows) ? rows : []).forEach((row) => {
      const id = String(row?.id || '').trim();
      if (!id) return;
      if (String(row?.video?.playback || '').startsWith('blob:')) URL.revokeObjectURL(row.video.playback);
      if (String(row?.video?.still || '').startsWith('blob:')) URL.revokeObjectURL(row.video.still);
      void dropChatVideoFile(id);
      (row?.photoLocal || []).forEach((url) => {
        if (String(url).startsWith('blob:')) URL.revokeObjectURL(url);
      });
      photoHydrateRef.current.delete(id);
      void dropChatPhotoFiles(id);
      forgetClipLocal(row);
      voiceFilesRef.current.delete(id);
      void dropChatVoiceFile(id, row?.voice?.url);
    });
  };

  const attachSavedClips = async (item) => {
    const id = String(item?.id || '').trim();
    const remote = clipCards(item?.clips)
      .map((clip) => String(clip?.url || '').trim())
      .filter((url) => url && !url.startsWith('blob:'));
    const known = messagesRef.current.find((row) => row.id === id);
    if (!id || !remote.length || item.clipLocal?.length === remote.length || known?.clipLocal?.length === remote.length) return;
    if (clipHydrateRef.current.has(id)) return;
    clipHydrateRef.current.add(id);
    try {
      const owned = clipSendFilesRef.current.get(remote.join('|'));
      let blobs = owned?.length === remote.length ? owned : await readChatClipFiles(id, remote.length);
      if (!blobs) {
        blobs = await Promise.all(remote.map((url) => downloadRemoteFile(url)));
        if (blobs.some((blob) => !(blob instanceof Blob) || !blob.size)) throw new Error('Video yo‘q');
      }
      clipSendFilesRef.current.delete(remote.join('|'));
      await saveChatClipFiles(id, blobs);
      putClipLocal(id, blobs.map((blob) => URL.createObjectURL(blob)));
    } catch {
      clipHydrateRef.current.delete(id);
    }
  };

  const keepLocalClips = async (id, files) => {
    const list = (Array.isArray(files) ? files : []).filter((blob) => blob instanceof Blob && blob.size);
    if (!id || !list.length) return [];
    clipHydrateRef.current.add(id);
    await saveChatClipFiles(id, list);
    return list.map((blob) => URL.createObjectURL(blob));
  };

  const putPhotoLocal = (id, urls) => {
    setMessages((current) => current.map((row) => {
      if (row.id !== id) return row;
      const previous = Array.isArray(row.photoLocal) ? row.photoLocal : [];
      if (previous.length === urls.length && previous.every((url, index) => url === urls[index])) return row;
      previous.forEach((url) => {
        if (!urls.includes(url) && String(url).startsWith('blob:')) URL.revokeObjectURL(url);
      });
      return { ...row, photoLocal: urls, photoCaching: false };
    }));
  };

  const attachSavedPhotos = async (item) => {
    const id = String(item?.id || '').trim();
    const remote = (Array.isArray(item?.photos) ? item.photos : [])
      .map((url) => String(url?.url || url || '').trim())
      .filter((url) => url && !url.startsWith('blob:'));
    if (!id || !remote.length || item.photoLocal?.length === remote.length) return;
    if (photoHydrateRef.current.has(id)) return;
    photoHydrateRef.current.add(id);
    try {
      const owned = photoSendFilesRef.current.get(remote.join('|'));
      let blobs = owned?.length === remote.length ? owned : await readChatPhotoFiles(id, remote.length);
      if (!blobs) {
        blobs = await Promise.all(remote.map((url) => downloadRemoteFile(url)));
        if (blobs.some((blob) => !(blob instanceof Blob) || !blob.size)) throw new Error('Rasm yo‘q');
      }
      photoSendFilesRef.current.delete(remote.join('|'));
      await saveChatPhotoFiles(id, blobs);
      putPhotoLocal(id, blobs.map((blob) => URL.createObjectURL(blob)));
    } catch {
      photoHydrateRef.current.delete(id);
      setMessages((current) => current.map((row) => (
        row.id === id ? { ...row, photoCaching: false } : row
      )));
    }
  };

  const load = useCallback(() => {
    const token = ++loadToken.current;
    if (!userId) return Promise.resolve({ stale: true });
    return loadChatThread(userId, meId).then(
      (data) => {
        const stale = token !== loadToken.current;
        if (!stale && data) {
          setChatGifCdn(data?.cdn);
          setChatStickerCdn(data?.cdn);
          setPeer(data?.peer || null);
          setBlockedMe(data?.blockedMe === true);
          setBlockedByMe(data?.blockedByMe === true);
          const incoming = Array.isArray(data?.messages) ? data.messages : [];
          const kept = incoming.map((item) => {
            const local = pendingRef.current.find((row) => pendingMatch(row, item));
            const withAnim = item.animationId || !local?.animationId
              ? item
              : { ...item, animationId: local.animationId, animated: true };
            const withGif = withAnim.gif || !local?.gif
              ? withAnim
              : { ...withAnim, gif: local.gif };
            const withSticker = withGif.sticker || !local?.sticker
              ? withGif
              : { ...withGif, sticker: local.sticker };
            const previous = messagesRef.current.find((row) => row.id === item.id);
            const playback = previous?.video?.playback;
            const still = previous?.video?.still;
            const withVideo = withSticker.video?.url
              ? {
                ...withSticker,
                ...(previous?.downloadProgress != null ? { downloadProgress: previous.downloadProgress } : {}),
                video: {
                  ...withSticker.video,
                  ...(playback ? { playback } : {}),
                  ...(still ? { still } : {}),
                },
              }
              : withSticker;
            const blob = voiceFilesRef.current.get(item.id) || previous?.voice?.blob;
            let next = keepReply(withLocalVoice(withVideo, blob), local);
            if (previous?.photoLocal?.length) next = { ...next, photoLocal: previous.photoLocal };
            else if (next.photos?.length) next = { ...next, photoCaching: true };
            if (previous?.clipLocal?.length) next = { ...next, clipLocal: previous.clipLocal };
            return next;
          });
          setMessages(kept);
          rememberThread(userId, meId, {
            peer: data?.peer || null,
            messages: kept.map((row) => {
              const next = { ...row };
              delete next.photoLocal;
              delete next.clipLocal;
              if (next.video?.playback) {
                const { playback, ...video } = next.video;
                next.video = video;
              }
              if (next.voice?.blob) {
                const { blob, ...voice } = next.voice;
                next.voice = voice;
              }
              return next;
            }),
            pins: Array.isArray(data?.pins) ? data.pins : [],
            blockedMe: data?.blockedMe === true,
            blockedByMe: data?.blockedByMe === true,
          });
          kept.forEach((item) => {
            if (item.video?.url && !item.video.playback) attachSavedVideo(item.id);
            if (item.photos?.length && !item.photoLocal?.length) attachSavedPhotos(item);
            if (item.clips?.length && !item.clipLocal?.length) attachSavedClips(item);
          });
          setPins(Array.isArray(data?.pins) ? data.pins : []);
          setPending((current) => {
            const left = dropMatchedPending(current, kept);
            pendingRef.current = left;
            return left;
          });
        }
        return { stale };
      },
      (err) => {
        if (err && typeof err === 'object') err.stale = token !== loadToken.current;
        throw err;
      }
    );
  }, [userId, meId]);

  useEffect(() => {
    if (!authReady) return undefined;
    if (!isLoggedIn) {
      clearThreadCache();
      setPeer(null);
      setMessages([]);
      setPins([]);
      setPending([]);
      setReplyTarget(null);
      setEditTarget(null);
      setVideoOpen(false);
      setPlaying(null);
      setPhotoView(null);
      setClipView(null);
      setClipDeleteOpen(false);
      setReady(true);
      return undefined;
    }
    let cancelled = false;
    const cached = readThread(userId, meId);
    if (cached) {
      setPeer(cached.peer || seedPeerOf(location.state?.peer, userId));
      setMessages(Array.isArray(cached.messages) ? cached.messages : []);
      setPins(Array.isArray(cached.pins) ? cached.pins : []);
      setBlockedMe(cached.blockedMe === true);
      setBlockedByMe(cached.blockedByMe === true);
      setReady(true);
    } else {
      setPeer(seedPeerOf(location.state?.peer, userId));
      setMessages([]);
      setPins([]);
      setBlockedMe(false);
      setBlockedByMe(false);
      setReady(false);
    }
    setPending([]);
    setReplyTarget(null);
    setEditTarget(null);
    setVideoOpen(false);
    setPlaying(null);
    setPhotoView(null);
    setClipView(null);
    setClipDeleteOpen(false);
    setBlockOpen(false);
    load()
      .catch((err) => {
        if (cancelled || err?.stale) return;
        if (readThread(userId, meId) || seedPeerOf(location.state?.peer, userId)) return;
        setPeer(null);
        setMessages([]);
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, isLoggedIn, load, seedPeerId, userId, meId]);

  useEffect(() => {
    const uploads = voiceUploadsRef.current;
    const files = voiceFilesRef.current;
    return () => {
      for (const controller of uploads.values()) controller.abort();
      uploads.clear();
      files.clear();
      messagesRef.current.forEach((row) => {
        (row.photoLocal || []).forEach((url) => {
          if (String(url).startsWith('blob:')) URL.revokeObjectURL(url);
        });
        (row.clipLocal || []).forEach((url) => {
          if (String(url).startsWith('blob:')) URL.revokeObjectURL(url);
        });
      });
      photoHydrateRef.current.clear();
      clipHydrateRef.current.clear();
      clipSendFilesRef.current.clear();
    };
  }, [userId, isLoggedIn]);

  useEffect(() => {
    if (!authReady) return undefined;
    if (!isLoggedIn) {
      setBackgroundImage(DEFAULT_CHAT_BG);
      return undefined;
    }
    let cancelled = false;
    fetchMyChatBackground()
      .then((choice) => {
        const image = choice?.image || DEFAULT_CHAT_BG;
        if (cancelled) return;
        setBackgroundImage(image);
        writeWallpaper(image);
      })
      .catch(() => {});
    const onSaved = (event) => {
      const image = event.detail?.image;
      if (!image) return;
      setBackgroundImage(image);
      warmWallpaper(image);
    };
    window.addEventListener('violet-chat-background', onSaved);
    return () => {
      cancelled = true;
      window.removeEventListener('violet-chat-background', onSaved);
    };
  }, [authReady, isLoggedIn]);

  useEffect(() => {
    if (!backgroundImage) return undefined;
    let cancelled = false;
    const imgSrc = backgroundImage.startsWith('http')
      ? backgroundImage
      : `${window.location.origin}${backgroundImage.startsWith('/') ? backgroundImage : `/${backgroundImage}`}`;
    getDominantColor(imgSrc).then((color) => {
      if (cancelled || !color) return;
      setHeaderColor(color);
      rememberWallpaperColor(backgroundImage, color);
    });
    return () => {
      cancelled = true;
    };
  }, [backgroundImage]);

  useEffect(() => {
    if (!authReady || !isLoggedIn || !userId || blockedMe || !/^[a-f0-9]{24}$/i.test(String(userId))) {
      setPeerOnline(false);
      return undefined;
    }
    let cancelled = false;
    setPeerOnline(false);
    watchPresence(userId)
      .then((online) => {
        if (!cancelled) setPeerOnline(online);
      })
      .catch(() => {
        if (!cancelled) setPeerOnline(false);
      });
    const onPresence = (event) => {
      if (cancelled || !sameId(event.detail?.userId, userId)) return;
      setPeerOnline(event.detail.online === true);
    };
    window.addEventListener('violet-presence', onPresence);
    return () => {
      cancelled = true;
      window.removeEventListener('violet-presence', onPresence);
      unwatchPresence(userId).catch(() => {});
    };
  }, [authReady, isLoggedIn, userId, blockedMe]);

  useEffect(() => {
    const onBubbles = (event) => {
      if (event.detail?.outgoing && event.detail?.incoming) setBubbles(event.detail);
    };
    window.addEventListener('violet-chat-bubbles', onBubbles);
    return () => window.removeEventListener('violet-chat-bubbles', onBubbles);
  }, []);

  useEffect(() => {
    const onText = (event) => {
      if (event.detail?.color) setTextChoice(event.detail);
    };
    window.addEventListener('violet-chat-text', onText);
    return () => window.removeEventListener('violet-chat-text', onText);
  }, []);

  const dropQuotedReply = (id) => {
    for (const [key, value] of repliesRef.current) {
      if (sameId(value?.id, id)) repliesRef.current.delete(key);
    }
    const strip = (row) => (sameId(row?.replyTo?.id, id) ? { ...row, replyTo: null } : row);
    setMessages((current) => current.map(strip));
    setPending((current) => current.map(strip));
    setReplyTarget((current) => (sameId(current?.id, id) ? null : current));
  };

  const flyQuotesAway = (id) => {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && typeof CSS !== 'undefined' && CSS.escape) {
      const nodes = document.querySelectorAll(`.chat-reply-quote[data-reply-id="${CSS.escape(String(id))}"]`);
      const layers = [...nodes].map((node) => shatterElement(node)).filter(Boolean);
      window.setTimeout(() => layers.forEach((layer) => layer.remove()), SHATTER_MS);
    }
    dropQuotedReply(id);
  };
  flyQuotesAwayRef.current = flyQuotesAway;

  flyMessageAwayRef.current = (id, after) => {
      const finish = () => {
      setMessages((current) => current.filter((row) => row.id !== id));
      setPending((current) => current.filter((row) => row.id !== id));
      setPins((current) => current.filter((row) => !sameId(row.id, id)));
      after?.();
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish();
      return;
    }
    if (holdRef.current?.id === id && holdUiRef.current?.shatter) {
      holdUiRef.current.shatter(finish);
      return;
    }
    const row = document.querySelector(`[data-message-id="${CSS.escape(String(id))}"]`);
    const block = row?.querySelector('.chat-block') || row;
    const layer = block ? shatterElement(block) : null;
    if (!row || !layer) {
      finish();
      return;
    }
    row.classList.add('is-shattering');
    window.setTimeout(() => {
      layer.remove();
      finish();
    }, SHATTER_MS);
  };

  useEffect(() => {
    if (!authReady || !isLoggedIn || !userId) return undefined;
    let closed = false;
    const close = openChatStream({
      onTyping: (item) => {
        if (closed || !sameId(item.userId, userId)) return;
        if (typingIdleRef.current) window.clearTimeout(typingIdleRef.current);
        if (!item.typing) {
          setPeerTyping(false);
          return;
        }
        setPeerTyping(true);
        typingIdleRef.current = window.setTimeout(() => setPeerTyping(false), 2500);
      },
      onRead: (item) => {
        if (closed || !sameId(item.userId, userId) || !item.readAt) return;
        setMessages((current) => current.map((row) => {
          if (sameId(row.senderId, userId) || row.readAt) return row;
          return { ...row, readAt: item.readAt };
        }));
      },
      onItem: (item) => {
        if (closed || !item?.id) return;
        const fromPeer = sameId(item.senderId, userId);
        const toPeer = sameId(item.recipientId, userId);
        if (!fromPeer && !toPeer) return;
        if (fromPeer) {
          if (typingIdleRef.current) window.clearTimeout(typingIdleRef.current);
          setPeerTyping(false);
          setMessages((current) => upsertMessage(current, item));
          attachSavedVideo(item.id);
          if (item.photos?.length) attachSavedPhotos(item);
          if (item.clips?.length) attachSavedClips(item);
          load().catch(() => {});
          return;
        }
        const remoteUrl = String(item.video?.url || '');
        const videoLocal = remoteUrl
          ? pendingRef.current.find((row) => row.remoteUrl === remoteUrl)
          : null;
        if (videoLocal) {
          setPending((current) => current.filter((row) => row.id !== videoLocal.id));
        }
        const local = videoLocal || pendingRef.current.find((row) => pendingMatch(row, item));
        const voiceBlob = voiceFilesRef.current.get(item.id);
        if (voiceBlob) void saveChatVoiceFile(item.id, voiceBlob, item.voice?.url);
        const shown = keepReply(withLocalVoice(item, voiceBlob), local);
        setPending((current) => {
          const left = dropMatchedPending(current, [shown]);
          pendingRef.current = left;
          return left;
        });
        setMessages((current) => upsertMessage(current, shown));
        if (shown.video?.url && !shown.video.playback) attachSavedVideo(shown.id);
        if (shown.photos?.length) attachSavedPhotos(shown);
        if (shown.clips?.length) attachSavedClips(shown);
      },
      onEdit: (item) => {
        if (closed || !item?.id) return;
        paintEditRef.current(item);
      },
      onPin: (item) => {
        if (closed || !item?.id) return;
        if (item.pinned) {
          setPins((current) => [
            {
              id: item.id,
              kind: item.kind || 'text',
              text: String(item.text || ''),
              animated: item.animated === true,
              ...(item.animationId ? { animationId: item.animationId } : {}),
              ...(item.gif ? { gif: item.gif } : {}),
              ...(item.sticker ? { sticker: item.sticker } : {}),
              ...(item.media ? { media: String(item.media) } : {}),
              at: item.at || new Date().toISOString(),
            },
            ...current.filter((row) => !sameId(row.id, item.id)),
          ].sort((left, right) => new Date(right.at || 0) - new Date(left.at || 0)));
          return;
        }
        setPins((current) => current.filter((row) => !sameId(row.id, item.id)));
      },
      onReact: (item) => {
        if (closed || !item?.id || !item?.userId) return;
        const apply = (rows) => rows.map((row) => {
          if (!sameId(row.id, item.id)) return row;
          const rest = (row.reactions || []).filter((reaction) => !sameId(reaction.userId, item.userId));
          if (!item.emoji) return { ...row, reactions: rest };
          return {
            ...row,
            reactions: [...rest, {
              userId: item.userId,
              emoji: item.emoji,
              ...(item.emojiId ? { emojiId: item.emojiId } : {}),
              at: item.at,
            }],
          };
        });
        setMessages(apply);
        setPending(apply);
      },
      onDelete: (item) => {
        if (closed || !item?.id) return;
        const kept = messagesRef.current.find((row) => row.id === item.id);
        if (String(kept?.video?.playback || '').startsWith('blob:')) URL.revokeObjectURL(kept.video.playback);
        if (String(kept?.video?.still || '').startsWith('blob:')) URL.revokeObjectURL(kept.video.still);
        dropChatVideoFile(item.id);
        (kept?.photoLocal || []).forEach((url) => {
          if (String(url).startsWith('blob:')) URL.revokeObjectURL(url);
        });
        photoHydrateRef.current.delete(item.id);
        void dropChatPhotoFiles(item.id);
        forgetClipLocal(kept);
        voiceFilesRef.current.delete(item.id);
        void dropChatVoiceFile(item.id);
        const id = item.id;
        const held = holdRef.current?.id === id;
        flyQuotesAwayRef.current(id);
        flyMessageAwayRef.current(id, () => {
          if (held) closeHoldRef.current();
        });
      },
      onReconnect: () => {
        if (!closed) load().catch(() => {});
      },
      onThreadGone: (item) => {
        if (closed || !sameId(item?.peerId, userId)) return;
        leaveDeletedThread();
      },
      onBlock: (item) => {
        if (closed || !sameId(item?.userId, userId)) return;
        if (item.blocked === false) {
          setBlockedMe(false);
          load().catch(() => {});
          return;
        }
        setBlockedMe(true);
        setPeerTyping(false);
        setPeerOnline(false);
        setPeer((current) => (current ? { ...current, avatar: '', hideAvatar: true } : current));
      },
    });
    const onVisible = () => {
      if (document.visibilityState === 'visible') load().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      closed = true;
      if (typingIdleRef.current) window.clearTimeout(typingIdleRef.current);
      close();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [authReady, isLoggedIn, leaveDeletedThread, load, navigate, userId]);

  const deliver = (localId, text, replyTo = null, animationId = '', gif = '', sticker = '') => {
    sendChatMessage(userId, text, replyTo, animationId, gif, null, null, null, sticker)
      .then((saved) => {
        if (!saved?.id) {
          setPending((current) => current.map((row) => (
            row.id === localId ? { ...row, status: 'failed' } : row
          )));
          return;
        }
        const sentId = String(animationId || '').trim();
        const sentGif = String(gif || '').trim();
        const sentSticker = String(sticker || '').trim();
        let mergedBase = saved;
        if (sentId && !mergedBase.animationId) mergedBase = { ...mergedBase, animationId: sentId, animated: true };
        if (sentGif && !mergedBase.gif) mergedBase = { ...mergedBase, gif: sentGif };
        if (sentSticker && !mergedBase.sticker) mergedBase = { ...mergedBase, sticker: sentSticker };
        if (mergedBase.replyTo && replyTo?.animationId && !mergedBase.replyTo.animationId) {
          mergedBase = { ...mergedBase, replyTo: { ...mergedBase.replyTo, animationId: replyTo.animationId, animated: true } };
        }
        if (mergedBase.replyTo && replyTo?.gif && !mergedBase.replyTo.gif) {
          mergedBase = { ...mergedBase, replyTo: { ...mergedBase.replyTo, gif: replyTo.gif } };
        }
        if (mergedBase.replyTo && replyTo?.video?.url && !mergedBase.replyTo.video?.url) {
          mergedBase = { ...mergedBase, replyTo: { ...mergedBase.replyTo, video: replyTo.video } };
        }
        if (mergedBase.replyTo && replyTo?.photo && !mergedBase.replyTo.photo) {
          mergedBase = { ...mergedBase, replyTo: { ...mergedBase.replyTo, photo: replyTo.photo } };
        }
        if (mergedBase.replyTo && replyTo?.clips?.length && !mergedBase.replyTo.clips?.length) {
          mergedBase = { ...mergedBase, replyTo: { ...mergedBase.replyTo, clips: replyTo.clips } };
        }
        const merged = mergedBase;
        const shown = keepReply(withKeptReply(merged, replyTo), replyTo);
        rememberReply(localId, replyOf(shown));
        setPending((current) => current.filter((row) => row.id !== localId));
        setMessages((current) => upsertMessage(current, shown));
      })
      .catch(() => {
        setPending((current) => current.map((row) => (
          row.id === localId ? { ...row, status: 'failed' } : row
        )));
      });
  };

  const replyFrom = (item) => {
    if (!item?.id || String(item.id).startsWith('local-')) return null;
    const sourceVideo = item.video?.url ? item.video : null;
    const video = sourceVideo ? {
      url: sourceVideo.url,
      ...(sourceVideo.still ? { still: sourceVideo.still } : {}),
      ...(sourceVideo.poster ? { poster: sourceVideo.poster } : {}),
      ...(sourceVideo.playback ? { playback: sourceVideo.playback } : {}),
      start: Number(sourceVideo.start) || 0,
      duration: Number(sourceVideo.duration) || 0,
    } : null;
    const storedPhotos = Array.isArray(item.photoLocal) && item.photoLocal.length ? item.photoLocal : item.photos;
    const photo = String((Array.isArray(storedPhotos) ? storedPhotos : []).find(Boolean) || '').trim();
    const clips = clipCards(item.clips);
    const text = String(item.text || '').trim() || (item.sticker ? (lang === 'ru' ? 'Стикер' : 'Stiker') : '') || (item.voice?.duration ? 'Ovozli xabar' : '') || (photo ? (lang === 'ru' ? 'Фото' : 'Rasm') : '') || (clips.length || video ? (lang === 'ru' ? 'Видео' : 'Video') : '');
    if (!text) return null;
    return {
      id: item.id,
      senderId: item.senderId,
      text,
      ...(photo ? { photo } : {}),
      ...(clips.length ? { clips } : {}),
      ...(video && !clips.length ? { video } : {}),
      ...(item.animationId ? { animationId: item.animationId } : {}),
      ...(item.gif ? { gif: item.gif } : {}),
      ...(item.sticker ? { sticker: item.sticker } : {}),
      ...(item.animated || item.animationId ? { animated: true } : {}),
    };
  };

  const openClipView = (item, index, origin) => {
    const clips = viewableClips(item);
    if (!clips.length) return;
    void attachSavedClips(item);
    const at = Math.min(Math.max(0, Number(index) || 0), clips.length - 1);
    setClipView({
      id: item.id,
      index: at,
      clips,
      mine: sameId(item.senderId, profile?.id),
      sentAt: item.createdAt || '',
      origin: origin ? { ...origin, mediaIndex: at } : null,
    });
  };

  const openPhotoView = (item, index, origin, fallbackUrl = '') => {
    const shots = item ? viewablePhotos(item) : [];
    const fallback = String(fallbackUrl || '').trim();
    const photos = shots.length ? shots : (fallback ? [fallback] : []);
    if (!photos.length) return;
    const at = shots.length
      ? Math.min(Math.max(0, index), photos.length - 1)
      : 0;
    setPhotoView({
      id: item?.id,
      index: at,
      photos,
      mine: item ? sameId(item.senderId, profile?.id) : false,
      sentAt: item?.createdAt || '',
      origin: origin ? { ...origin, mediaIndex: at } : null,
      remotePhotos: shots.length
        ? (Array.isArray(item?.photos) ? item.photos : [])
          .map((url) => String(url || '').trim())
          .filter((url) => url && !url.startsWith('blob:'))
        : (fallback && !fallback.startsWith('blob:') ? [fallback] : []),
    });
  };

  const beginReply = (item) => {
    const reply = replyFrom(item);
    if (!reply) return false;
    setEditTarget(null);
    setReplyTarget(reply);
    return true;
  };

  const beginEdit = (item) => {
    const text = String(item?.text || '').trim();
    if (!item?.id || !item?.mine || !text || String(item.id).startsWith('local-')) return false;
    if (item.gif || item.animationId || item.animated || item.photos?.length) return false;
    const quotePlain = Boolean(String(item.quote || '').trim())
      && !item.quoteGif
      && !item.quoteAnimationId
      && item.quoteAnimated !== true;
    setReplyTarget(null);
    setEditTarget({
      id: item.id,
      text,
      preview: text,
      quoteText: quotePlain ? String(item.quote) : '',
      quoteEditable: quotePlain,
      quoteId: quotePlain ? item.replyId || '' : '',
      quoteMine: quotePlain && sameId(item.quoteSenderId, profile?.id),
    });
    return true;
  };

  const commitEdit = (text, quoteText) => {
    const target = editTarget;
    if (!target?.id) return;
    const before = messages;
    const cachedReplies = new Map(repliesRef.current);
    const nextQuote = String(quoteText || '').trim();
    const replyTo = target.quoteEditable
      ? {
        ...(messages.find((row) => row.id === target.id)?.replyTo || {}),
        text: nextQuote || target.quoteText,
      }
      : undefined;
    const related = target.quoteMine && target.quoteId && nextQuote && nextQuote !== target.quoteText
      ? [{ id: target.quoteId, text: nextQuote }]
      : [];
    paintEdit({
      id: target.id,
      text,
      ...(replyTo ? { replyTo } : {}),
      related,
    });
    setEditTarget(null);
    reportTyping(false);
    editChatMessage(target.id, text, target.quoteEditable ? quoteText : undefined)
      .then((saved) => {
        if (saved?.id) paintEdit(saved);
      })
      .catch(() => {
        repliesRef.current = cachedReplies;
        setMessages(before);
        setEditTarget(target);
      });
  };

  const openHold = ({ item, mine, quote, anchor }) => {
    if (!item?.id || String(item.id).startsWith('local-')) return;
    setReactionOpen(false);
    setDeleteOpen(false);
    setPinOpen(false);
    setHold({
      id: item.id,
      text: item.text,
      senderId: item.senderId,
      mine,
      quote,
      replyId: item.replyTo?.id || '',
      animated: item.animated === true,
      animationId: item.animationId || '',
      gif: item.gif || '',
      sticker: item.sticker || '',
      photos: item.photoLocal?.length ? item.photoLocal : (Array.isArray(item.photos) ? item.photos : []),
      clips: Array.isArray(item.clips) ? item.clips : [],
      link: item.link || null,
      video: item.video?.url ? item.video : null,
      voice: item.voice,
      voiceId: item.id,
      quoteAnimated: item.replyTo?.animated === true,
      quoteAnimationId: item.replyTo?.animationId || '',
      quoteGif: item.replyTo?.gif || '',
      quoteVideo: messages.find((row) => sameId(row.id, item.replyTo?.id))?.video || item.replyTo?.video || null,
      quotePhotos: (() => {
        const source = messages.find((row) => sameId(row.id, item.replyTo?.id));
        const list = source?.photoLocal?.length ? source.photoLocal : source?.photos;
        const shots = (Array.isArray(list) ? list : []).map((url) => String(url || '').trim()).filter(Boolean);
        if (shots.length) return shots;
        const one = String(item.replyTo?.photo || '').trim();
        return one ? [one] : [];
      })(),
      quoteClips: clipCards(messages.find((row) => sameId(row.id, item.replyTo?.id))?.clips || item.replyTo?.clips),
      anchor,
      quoteSenderId: item.replyTo?.senderId || '',
      pinned: pins.some((pin) => sameId(pin.id, item.id)),
    });
  };

  const copyHold = async () => {
    const text = String(hold?.text || '');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    dismissHoldRef.current(releaseAll);
  };

  const shareHoldToPeople = async (ids) => {
    const list = (Array.isArray(ids) ? ids : []).map((id) => String(id || '').trim()).filter(Boolean);
    const item = messagesRef.current.find((row) => sameId(row.id, holdRef.current?.id)) || holdRef.current;
    if (!list.length || !item) return;
    const photos = (Array.isArray(item.photos) ? item.photos : []).map((url) => remoteHttp(url?.url || url)).filter(Boolean);
    const clips = clipCards(item.clips).filter((clip) => remoteHttp(clip.url) && (remoteHttp(clip.poster) || clip.poster));
    const videoUrl = remoteHttp(item.video?.url);
    const gifRaw = String(item.gif || '').trim();
    const gif = chatGifUrls(gifRaw).find((url) => /^https?:\/\//i.test(url)) || gifRaw;
    const animationId = String(item.animationId || '').trim();
    const text = String(item.text || '').trim();
    const voiceUrl = remoteHttp(item.voice?.url);
    const voiceBlob = item.voice?.blob || (item.voice?.duration ? await readChatVoiceFile(item.id, item.voice?.url) : null);
    await Promise.all(list.map((id) => {
      if (photos.length) return sendChatMessage(id, '', null, '', '', null, photos);
      if (clips.length) return sendChatClips(id, clips);
      if (videoUrl) {
        return sendChatMessage(id, '', null, '', '', {
          url: videoUrl,
          duration: Number(item.video?.duration) || 0,
          start: Number(item.video?.start) || 0,
          viewOnce: item.video?.viewOnce === true,
          ...(remoteHttp(item.video?.poster) ? { poster: remoteHttp(item.video.poster) } : {}),
        });
      }
      if (gif) return sendChatMessage(id, '', null, '', gif);
      if (stickerId(item.sticker)) return sendChatMessage(id, '', null, '', '', null, null, null, stickerId(item.sticker));
      if (animationId) return sendChatMessage(id, '', null, animationId);
      if (voiceUrl) {
        return sendChatMessage(id, '', null, '', '', null, null, {
          url: voiceUrl,
          duration: Number(item.voice?.duration) || 0,
        });
      }
      if (voiceBlob) return sendVoiceMessage(id, voiceBlob, `fwd-${Date.now()}-${id}`);
      return sendChatMessage(id, text);
    }));
  };

  const reactToMessage = (id, emoji) => {
    const char = String(emoji?.char || '').trim();
    if (!id || !char || String(id).startsWith('local-')) return;
    if (emoji?.id) rememberEmoji(emoji.id);
    const me = String(profile?.id || '');
    const source = messages.find((row) => sameId(row.id, id)) || pending.find((row) => sameId(row.id, id));
    const before = source?.reactions || [];
    const mine = before.find((row) => sameId(row.userId, me));
    if (mine?.emoji === char) return;
    const paint = (reactions) => {
      const apply = (rows) => rows.map((row) => (sameId(row.id, id) ? { ...row, reactions } : row));
      setMessages(apply);
      setPending(apply);
    };
    const kept = before.filter((row) => !sameId(row.userId, me));
    paint([...kept, {
      userId: me,
      emoji: char,
      ...(emoji?.id ? { emojiId: emoji.id } : {}),
      at: new Date().toISOString(),
    }]);
    reactChatMessage(id, char, emoji?.id || '')
      .then((saved) => {
        if (!saved?.id) return;
        paint(saved.emoji ? [...kept, {
          userId: saved.userId || me,
          emoji: saved.emoji,
          ...(saved.emojiId ? { emojiId: saved.emojiId } : {}),
          at: saved.at,
        }] : kept);
      })
      .catch(() => paint(before));
  };

  const reactToHold = (emoji) => {
    reactToMessage(hold?.id, emoji);
  };

  const clearReaction = (item) => {
    const id = item?.id;
    if (!id || String(id).startsWith('local-')) return;
    const me = String(profile?.id || '');
    const source = messages.find((row) => sameId(row.id, id)) || pending.find((row) => sameId(row.id, id)) || item;
    const before = source?.reactions || [];
    const kept = before.filter((row) => !sameId(row.userId, me));
    if (kept.length === before.length) return;
    const paint = (reactions) => {
      const apply = (rows) => rows.map((row) => (sameId(row.id, id) ? { ...row, reactions } : row));
      setMessages(apply);
      setPending(apply);
    };
    paint(kept);
    reactChatMessage(id, '')
      .then((saved) => {
        if (!saved?.id) return;
        paint(saved.emoji ? [...kept, {
          userId: saved.userId || me,
          emoji: saved.emoji,
          ...(saved.emojiId ? { emojiId: saved.emojiId } : {}),
          at: saved.at,
        }] : kept);
      })
      .catch(() => paint(before));
  };

  const confirmPin = (forPeer) => {
    const item = hold;
    if (!item?.id || pinBusy) return;
    const previous = pins;
    const source = messages.find((row) => sameId(row.id, item.id));
    const stored = (value) => {
      const url = String(value || '').trim();
      return url && !url.startsWith('blob:') ? url : '';
    };
    const firstStored = (list, pick) => (Array.isArray(list) ? list : [])
      .map((entry) => stored(pick(entry)))
      .find(Boolean) || '';
    const photos = source?.photos?.length ? source.photos : item.photos;
    const clips = source?.clips?.length ? source.clips : item.clips;
    const video = source?.video?.poster || source?.video?.url || source?.video?.still ? source.video : item.video;
    const photo = firstStored(photos, (entry) => entry);
    const poster = firstStored(clips, (entry) => entry?.poster);
    const note = stored(video?.poster) || String(video?.still || '').trim();
    const ru = lang === 'ru';
    const draft = photo
      ? { kind: 'photo', media: photo, text: ru ? 'Фото' : 'Rasm' }
      : poster
        ? { kind: 'video', media: poster, text: ru ? 'Видео' : 'Video' }
        : (note || video?.url)
          ? { kind: 'note', ...(note ? { media: note } : {}), text: ru ? 'Видеосообщение' : 'Video xabar' }
          : (source?.voice?.duration || item.voice?.duration)
            ? { kind: 'voice', text: ru ? 'Голосовое сообщение' : 'Ovozli xabar' }
            : (source?.sticker || item.sticker)
              ? { kind: 'sticker', text: ru ? 'Стикер' : 'Stiker' }
            : item.animationId
              ? { kind: 'anim', text: ru ? 'Анимация' : 'Animatsiya' }
              : { kind: 'text', text: String(item.text || source?.text || '') };
    const next = {
      id: item.id,
      kind: draft.kind,
      text: draft.text,
      animated: item.animated === true,
      ...(item.animationId ? { animationId: item.animationId } : {}),
      ...(item.gif ? { gif: item.gif } : {}),
      ...(item.sticker ? { sticker: item.sticker } : {}),
      ...(draft.media ? { media: draft.media } : {}),
      at: new Date().toISOString(),
    };
    setPins((current) => [next, ...current.filter((row) => !sameId(row.id, next.id))]
      .sort((left, right) => new Date(right.at || 0) - new Date(left.at || 0)));
    setPinOpen(false);
    setPinBusy(true);
    dismissHoldRef.current(releaseAll);
    pinChatMessage(item.id, forPeer)
      .catch(() => setPins(previous))
      .finally(() => setPinBusy(false));
  };

  const unpinHold = () => {
    const id = hold?.id;
    if (!id) return;
    const previous = pins;
    setPins((current) => current.filter((row) => !sameId(row.id, id)));
    unpinChatMessage(id).catch(() => setPins(previous));
    releaseAll();
  };

  const confirmThreadDelete = (forPeer) => {
    const id = String(userId || peer?.id || '').trim();
    if (!id || threadDeleteBusy) return;
    setThreadDeleteBusy(true);
    hideChatThread(id, forPeer === true)
      .then(() => {
        leaveDeletedThread();
      })
      .catch(() => {
        setThreadDeleteBusy(false);
      });
  };

  const confirmDelete = (forPeer) => {
    const id = hold?.id;
    if (!id || deleteBusy) return;
    const kept = messages.find((row) => row.id === id) || pending.find((row) => row.id === id) || null;
    const quoted = [...messages, ...pending].filter((row) => sameId(row?.replyTo?.id, id));
    setDeleteBusy(true);
    setDeleteOpen(false);
    let failed = false;
    const request = deleteChatMessage(id, forPeer).catch(() => {
      failed = true;
    }).finally(() => setDeleteBusy(false));
    if (forPeer) flyQuotesAway(id);
    flyMessageAwayRef.current(id, () => {
      releaseAll();
      request.then(() => {
        if (!failed) {
          (kept?.photoLocal || []).forEach((url) => {
            if (String(url).startsWith('blob:')) URL.revokeObjectURL(url);
          });
          dropChatVideoFile(id);
          photoHydrateRef.current.delete(id);
          void dropChatPhotoFiles(id);
          forgetClipLocal(kept);
          voiceFilesRef.current.delete(id);
          void dropChatVoiceFile(id);
          return;
        }
        if (!kept) return;
        setMessages((current) => {
          const restored = current.some((row) => row.id === id)
            ? current
            : [...current, kept].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
          if (!forPeer || !quoted.length) return restored;
          return restored.map((row) => {
            const previous = quoted.find((item) => item.id === row.id);
            return previous ? { ...row, replyTo: previous.replyTo } : row;
          });
        });
      });
    });
  };

  const confirmPhotoDelete = (forPeer) => {
    const id = photoView?.id;
    if (!id || deleteBusy) return;
    const kept = messages.find((row) => row.id === id) || pending.find((row) => row.id === id) || null;
    const quoted = [...messages, ...pending].filter((row) => sameId(row?.replyTo?.id, id));
    setDeleteBusy(true);
    setPhotoDeleteOpen(false);
    let failed = false;
    const request = deleteChatMessage(id, forPeer).catch(() => {
      failed = true;
    }).finally(() => setDeleteBusy(false));
    if (forPeer) flyQuotesAway(id);
    const layer = photoUiRef.current?.shatter?.() || null;
    const row = document.querySelector(`[data-message-id="${CSS.escape(String(id))}"]`);
    if (row) row.classList.add('is-shattering');
    const finish = () => {
      layer?.remove();
      setMessages((current) => current.filter((item) => item.id !== id));
      setPending((current) => current.filter((item) => item.id !== id));
      setPins((current) => current.filter((item) => !sameId(item.id, id)));
      photoUiRef.current?.close?.();
      request.then(() => {
        if (!failed) {
          (kept?.photoLocal || []).forEach((url) => {
            if (String(url).startsWith('blob:')) URL.revokeObjectURL(url);
          });
          dropChatVideoFile(id);
          photoHydrateRef.current.delete(id);
          void dropChatPhotoFiles(id);
          forgetClipLocal(kept);
          voiceFilesRef.current.delete(id);
          void dropChatVoiceFile(id);
          return;
        }
        if (!kept) return;
        setMessages((current) => {
          const restored = current.some((item) => item.id === id)
            ? current
            : [...current, kept].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
          if (!forPeer || !quoted.length) return restored;
          return restored.map((item) => {
            const previous = quoted.find((entry) => entry.id === item.id);
            return previous ? { ...item, replyTo: previous.replyTo } : item;
          });
        });
      });
    };
    if (!layer) {
      photoUiRef.current?.close?.();
      flyMessageAwayRef.current(id, () => {
        request.then(() => {
          if (!failed) {
            (kept?.photoLocal || []).forEach((url) => {
              if (String(url).startsWith('blob:')) URL.revokeObjectURL(url);
            });
            dropChatVideoFile(id);
            photoHydrateRef.current.delete(id);
            void dropChatPhotoFiles(id);
            forgetClipLocal(kept);
            voiceFilesRef.current.delete(id);
            void dropChatVoiceFile(id);
            return;
          }
          if (!kept) return;
          setMessages((current) => {
            const restored = current.some((item) => item.id === id)
              ? current
              : [...current, kept].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
            if (!forPeer || !quoted.length) return restored;
            return restored.map((item) => {
              const previous = quoted.find((entry) => entry.id === item.id);
              return previous ? { ...item, replyTo: previous.replyTo } : item;
            });
          });
        });
      });
      return;
    }
    window.setTimeout(finish, SHATTER_MS);
  };

  const confirmClipDelete = (forPeer) => {
    const id = clipView?.id;
    if (!id || deleteBusy) return;
    const kept = messages.find((row) => row.id === id) || pending.find((row) => row.id === id) || null;
    const quoted = [...messages, ...pending].filter((row) => sameId(row?.replyTo?.id, id));
    setDeleteBusy(true);
    setClipDeleteOpen(false);
    let failed = false;
    const request = deleteChatMessage(id, forPeer).catch(() => {
      failed = true;
    }).finally(() => setDeleteBusy(false));
    if (forPeer) flyQuotesAway(id);
    setClipView(null);
    setMessages((current) => current.filter((item) => item.id !== id));
    setPending((current) => current.filter((item) => item.id !== id));
    setPins((current) => current.filter((item) => !sameId(item.id, id)));
    request.then(() => {
      if (!failed) {
        forgetClipLocal(kept);
        return;
      }
      if (!kept) return;
      setMessages((current) => {
        const restored = current.some((item) => item.id === id)
          ? current
          : [...current, kept].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
        if (!forPeer || !quoted.length) return restored;
        return restored.map((item) => {
          const previous = quoted.find((entry) => entry.id === item.id);
          return previous ? { ...item, replyTo: previous.replyTo } : item;
        });
      });
    });
  };

  useEffect(() => {
    if (!hold) return undefined;
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      if (reactionUiRef.current?.close) {
        reactionUiRef.current.close();
        return;
      }
      if (pinOpen) {
        setPinOpen(false);
        return;
      }
      if (deleteOpen) {
        setDeleteOpen(false);
        return;
      }
      dismissHoldRef.current(releaseAll);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hold, deleteOpen, pinOpen, releaseAll]);

  const sendNow = (text, replyOverride = undefined) => {
    const replyTo = replyOverride === undefined ? replyTarget : replyOverride;
    const localId = `local-${Date.now()}-${localSeq.current + 1}`;
    localSeq.current += 1;
    if (replyOverride === undefined) setReplyTarget(null);
    setPending((current) => [...current, {
      id: localId,
      senderId: profile?.id,
      recipientId: userId,
      text,
      createdAt: new Date().toISOString(),
      status: 'sending',
      replyTo: replyTo ? { ...replyTo } : null,
    }]);
    deliver(localId, text, replyTo);
  };

  const sendAnimation = (item) => {
    const animationId = String(item?.id || '').trim();
    const name = String(item?.name || '').trim();
    if (!/^[0-9]{1,12}$/.test(animationId) || !name) return;
    const replyTo = replyTarget;
    const localId = `local-${Date.now()}-${localSeq.current + 1}`;
    localSeq.current += 1;
    setReplyTarget(null);
    setPending((current) => [...current, {
      id: localId,
      senderId: profile?.id,
      recipientId: userId,
      text: name,
      animationId,
      animated: true,
      createdAt: new Date().toISOString(),
      status: 'sending',
      replyTo: replyTo ? { ...replyTo } : null,
    }]);
    deliver(localId, name, replyTo, animationId);
  };

  const sendGif = (item) => {
    const file = String(item?.file || '').trim();
    const known = gifByFile(file);
    const name = String(known?.name || item?.name || '').trim();
    if (!known || !name) return;
    const gif = chatGifUrls(file)[0] || file;
    const replyTo = replyTarget;
    const localId = `local-${Date.now()}-${localSeq.current + 1}`;
    localSeq.current += 1;
    setReplyTarget(null);
    setPending((current) => [...current, {
      id: localId,
      senderId: profile?.id,
      recipientId: userId,
      text: '',
      gif,
      createdAt: new Date().toISOString(),
      status: 'sending',
      replyTo: replyTo ? { ...replyTo } : null,
    }]);
    deliver(localId, '', replyTo, '', gif);
  };

  const sendSticker = (item) => {
    const file = stickerId(item?.file);
    const known = stickerByFile(file);
    if (!known || !file) return;
    const replyTo = replyTarget;
    const localId = `local-${Date.now()}-${localSeq.current + 1}`;
    localSeq.current += 1;
    setReplyTarget(null);
    setPending((current) => [...current, {
      id: localId,
      senderId: profile?.id,
      recipientId: userId,
      text: '',
      sticker: file,
      createdAt: new Date().toISOString(),
      status: 'sending',
      replyTo: replyTo ? { ...replyTo } : null,
    }]);
    deliver(localId, '', replyTo, '', '', file);
  };

  const downloadVideo = async (item) => {
    const id = item?.id;
    const source = String(item?.video?.url || '');
    if (!id || !source || videoFetchesRef.current.has(id)) return;
    if (item.video?.playback || source.startsWith('blob:')) return;
    videoFetchesRef.current.add(id);
    setMessages((current) => current.map((row) => (
      row.id === id ? { ...row, downloadProgress: 0 } : row
    )));
    try {
      const blob = await downloadRemoteFile(source, {
        onProgress: (ratio) => {
          const downloadProgress = Math.max(0, Math.min(99, Math.round((Number(ratio) || 0) * 100)));
          setMessages((current) => current.map((row) => (
            row.id === id ? { ...row, downloadProgress } : row
          )));
        },
      });
      if (!(blob instanceof Blob) || !blob.size) throw new Error('Yuklab bo‘lmadi');
      await saveChatVideoFile(id, blob);
      const playback = URL.createObjectURL(blob);
      setMessages((current) => current.map((row) => (
        row.id === id && row.video?.url
          ? { ...row, downloadProgress: undefined, video: { ...row.video, playback } }
          : row
      )));
    } catch {
      setMessages((current) => current.map((row) => (
        row.id === id ? { ...row, downloadProgress: undefined } : row
      )));
    } finally {
      videoFetchesRef.current.delete(id);
    }
  };

  const cancelVideo = (localId) => {
    const job = videoUploadsRef.current.get(localId);
    if (!job || job.saving) return;
    job.controller.abort();
    if (job.preview) URL.revokeObjectURL(job.preview);
    if (job.publicUrl) deleteUpload({ url: job.publicUrl }).catch(() => {});
    if (job.posterUrl) deleteUpload({ url: job.posterUrl }).catch(() => {});
    videoUploadsRef.current.delete(localId);
    setPending((current) => current.filter((row) => row.id !== localId));
  };

  const sendVideo = async (clip) => {
    const blob = clip?.blob;
    if (!blob || !isLoggedIn) return;
    const rawType = String(clip.type || blob.type || 'video/webm').split(';')[0].trim().toLowerCase();
    const contentType = ['video/mp4', 'video/webm', 'video/quicktime'].includes(rawType) ? rawType : 'video/webm';
    const ext = contentType === 'video/mp4' ? 'mp4' : contentType === 'video/quicktime' ? 'mov' : 'webm';
    const file = new File([blob], `chat.${ext}`, { type: contentType });
    const start = Math.min(60, Math.max(0, Number(clip.start) || 0));
    let duration = Math.min(60, Math.max(0.1, Number(clip.duration) || 1));
    if (start + duration > 60) duration = Math.max(0.1, 60 - start);
    const viewOnce = clip.viewOnce === true;
    const posterTask = captureChatPoster(blob, start);
    const preview = URL.createObjectURL(blob);
    const localId = `local-${Date.now()}-${localSeq.current + 1}`;
    localSeq.current += 1;
    const controller = new AbortController();
    videoUploadsRef.current.set(localId, { controller, preview, publicUrl: '', uploaded: false });
    setVideoOpen(false);
    setPending((current) => [...current, {
      id: localId,
      senderId: profile?.id,
      recipientId: userId,
      text: '',
      createdAt: new Date().toISOString(),
      video: { url: preview, duration, viewOnce, start },
      uploading: true,
      progress: 0,
    }]);
    try {
      const presign = await requestPresign({
        folder: 'chatVideos',
        contentType,
        filename: `chat.${ext}`,
      });
      const job = videoUploadsRef.current.get(localId);
      if (!job || controller.signal.aborted) return;
      job.publicUrl = presign.publicUrl;
      setPending((current) => current.map((row) => (
        row.id === localId ? { ...row, remoteUrl: presign.publicUrl } : row
      )));
      await putFileToR2(presign.uploadUrl, file, presign.headers || { 'Content-Type': contentType }, {
        signal: controller.signal,
        onProgress: (ratio) => {
          const progress = Math.min(99, Math.round((Number(ratio) || 0) * 100));
          setPending((current) => current.map((row) => (
            row.id === localId ? { ...row, progress } : row
          )));
        },
      });
      if (controller.signal.aborted || !videoUploadsRef.current.has(localId)) return;
      job.uploaded = true;
      setPending((current) => current.map((row) => (
        row.id === localId ? { ...row, progress: 100 } : row
      )));
      let poster = '';
      const posterBlob = await posterTask;
      if (posterBlob && !controller.signal.aborted && videoUploadsRef.current.has(localId)) {
        try {
          const shot = new File([posterBlob], 'chat.jpg', { type: 'image/jpeg' });
          const signed = await requestPresign({
            folder: 'chatVideos',
            contentType: 'image/jpeg',
            filename: 'chat.jpg',
          });
          await putFileToR2(signed.uploadUrl, shot, signed.headers || { 'Content-Type': 'image/jpeg' }, {
            signal: controller.signal,
          });
          poster = signed.publicUrl;
          job.posterUrl = poster;
        } catch (err) {
          if (err?.name === 'AbortError' || controller.signal.aborted) throw err;
          poster = '';
        }
      }
      if (controller.signal.aborted || !videoUploadsRef.current.has(localId)) return;
      job.saving = true;
      const saved = await sendChatMessage(userId, '', null, '', '', {
        url: presign.publicUrl,
        duration,
        start,
        viewOnce,
        ...(poster ? { poster } : {}),
      });
      if (!saved?.id) throw new Error('Video saqlanmadi');
      saveChatVideoFile(saved.id, blob);
      videoUploadsRef.current.delete(localId);
      const shown = saved.video?.url ? {
        ...saved,
        video: { ...saved.video, playback: preview },
      } : {
        ...saved,
        video: { url: presign.publicUrl, duration, start, viewOnce, ...(poster ? { poster } : {}), playback: preview },
      };
      setPending((current) => current.filter((row) => row.id !== localId));
      setMessages((current) => upsertMessage(current, shown));
    } catch (err) {
      const job = videoUploadsRef.current.get(localId);
      const savedAlready = messagesRef.current.some((row) => row.video?.url && row.video.url === job?.publicUrl);
      if (savedAlready) {
        if (job?.preview) URL.revokeObjectURL(job.preview);
        videoUploadsRef.current.delete(localId);
        setPending((current) => current.filter((row) => row.id !== localId));
        return;
      }
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      if (job?.uploaded && job.publicUrl) deleteUpload({ url: job.publicUrl }).catch(() => {});
      if (job?.posterUrl) deleteUpload({ url: job.posterUrl }).catch(() => {});
      if (job) job.saving = false;
      setPending((current) => current.map((row) => (
        row.id === localId ? { ...row, uploading: false, failed: true } : row
      )));
    }
  };

  const deliverVoice = async (row) => {
    const { id, voice, replyTo } = row;
    const uploads = voiceUploadsRef.current;
    if (uploads.has(id)) return;
    const controller = new AbortController();
    uploads.set(id, controller);
    let voiceMessageId;
    setPending((current) => current.map((item) => item.id === id ? { ...item, status: 'sending', sendError: undefined } : item));
    try {
      const draftId = id.slice('local-voice-'.length);
      // Match the server's idempotency key so a live event can replace the pending card.
      const bytes = new Blob([String(row.senderId).toLowerCase() + ':' + String(userId).toLowerCase() + ':' + draftId + ':', voice.blob]);
      const digest = await crypto.subtle.digest('SHA-256', await bytes.arrayBuffer());
      voiceMessageId = Array.from(new Uint8Array(digest, 0, 12), (byte) => byte.toString(16).padStart(2, '0')).join('');
      if (controller.signal.aborted) return;
      voiceFilesRef.current.set(voiceMessageId, voice.blob);
      setPending((current) => current.map((item) => item.id === id ? { ...item, voiceMessageId } : item));
      const saved = await sendVoiceMessage(userId, voice.blob, draftId, replyTo?.id, controller.signal);
      if (controller.signal.aborted || !voiceFilesRef.current.has(voiceMessageId)) return;
      void saveChatVoiceFile(saved.id, voice.blob, saved.voice?.url);
      setMessages((current) => upsertMessage(current, keepReply(withLocalVoice(saved, voice.blob), row)));
      setPending((current) => current.filter((item) => item.id !== id));
    } catch (error) {
      if (!controller.signal.aborted) {
        setPending((current) => current.map((item) => (
          item.id === id ? { ...item, status: 'failed', sendError: error.userMessage } : item
        )));
      }
    } finally {
      if (uploads.get(id) === controller) {
        uploads.delete(id);
        voiceFilesRef.current.delete(voiceMessageId);
      }
    }
  };

  const queueVoice = (blob, draftId, duration) => {
    const row = {
      id: 'local-voice-' + draftId,
      senderId: profile?.id,
      recipientId: userId,
      text: '',
      createdAt: new Date().toISOString(),
      voice: { duration, blob },
      status: 'sending',
      replyTo: replyTarget,
    };
    setPending((current) => [...current, row]);
    setReplyTarget(null);
    void deliverVoice(row);
  };

  const sendPhotos = async (files, reuseId = '') => {
    const picked = Array.from(files || []).filter(Boolean).slice(0, 10);
    if (!picked.length || !isLoggedIn) return;
    const localId = reuseId || `local-${Date.now()}-${localSeq.current + 1}`;
    if (photoBusyRef.current.has(localId)) return;
    photoBusyRef.current.add(localId);
    if (!reuseId) localSeq.current += 1;
    photoFilesRef.current.set(localId, picked);
    const existing = pendingRef.current.find((row) => row.id === localId);
    const previews = existing?.photos?.some((url) => String(url).startsWith('blob:'))
      ? existing.photos
      : picked.map((file) => URL.createObjectURL(file));
    const stamp = (current) => {
      const nextRow = {
        id: localId,
        senderId: profile?.id,
        recipientId: userId,
        text: '',
        photos: previews,
        createdAt: existing?.createdAt || new Date().toISOString(),
        status: 'sending',
      };
      const next = current.some((item) => item.id === localId)
        ? current.map((item) => (item.id === localId ? { ...item, ...nextRow } : item))
        : [...current, nextRow];
      pendingRef.current = next;
      return next;
    };
    setPending(stamp);
    const uploaded = [];
    const readyFiles = [];
    try {
      for (const file of picked) {
        const ready = await preparePhotoFile(file);
        const ext = PHOTO_TYPES[ready.type] || 'jpg';
        const presign = await requestPresign({
          folder: 'chatPhotos',
          contentType: ready.type,
          filename: `chat.${ext}`,
        });
        await putFileToR2(presign.uploadUrl, ready, presign.headers || { 'Content-Type': ready.type });
        readyFiles.push(ready);
        uploaded.push(presign.publicUrl);
      }
      setPending((current) => {
        const next = current.map((row) => (
          row.id === localId ? { ...row, remotePhotos: uploaded } : row
        ));
        pendingRef.current = next;
        return next;
      });
      photoSendFilesRef.current.set(uploaded.join('|'), readyFiles);
      const saved = await sendChatMessage(userId, '', null, '', '', null, uploaded);
      if (!saved?.id) throw new Error('Rasm saqlanmadi');
      photoSendFilesRef.current.delete(uploaded.join('|'));
      let photoLocal = messagesRef.current.find((row) => row.id === saved.id)?.photoLocal;
      if (!photoLocal?.length && !photoHydrateRef.current.has(saved.id)) {
        photoHydrateRef.current.add(saved.id);
        await saveChatPhotoFiles(saved.id, readyFiles);
        photoLocal = readyFiles.map((blob) => URL.createObjectURL(blob));
      }
      const already = messagesRef.current.some((row) => savedPhotoKey(row) === uploaded.join('|'));
      previews.forEach((url) => {
        if (String(url).startsWith('blob:')) URL.revokeObjectURL(url);
      });
      photoFilesRef.current.delete(localId);
      if (!already) {
        setMessages((current) => upsertMessage(current, {
          ...saved,
          photos: saved.photos?.length ? saved.photos : uploaded,
          ...(photoLocal?.length ? { photoLocal } : {}),
        }));
      }
      setPending((current) => current.filter((row) => row.id !== localId));
    } catch (err) {
      const savedAlready = messagesRef.current.some((row) => savedPhotoKey(row) === uploaded.join('|'));
      if (savedAlready) {
        previews.forEach((url) => {
          if (String(url).startsWith('blob:')) URL.revokeObjectURL(url);
        });
        photoFilesRef.current.delete(localId);
        setPending((current) => current.filter((row) => row.id !== localId));
        return;
      }
      photoSendFilesRef.current.delete(uploaded.join('|'));
      if (err?.status >= 400 && err.status < 500) {
        uploaded.forEach((url) => deleteUpload({ url }).catch(() => {}));
      }
      setPending((current) => current.map((row) => (
        row.id === localId ? { ...row, status: 'failed', sendError: err?.message || '', remotePhotos: undefined } : row
      )));
    } finally {
      photoBusyRef.current.delete(localId);
    }
  };

  const sendClips = (files) => {
    void deliverChatClips({
      files,
      userId,
      senderId: profile?.id,
      setPending,
      pendingRef,
      messagesRef,
      setMessages,
      upsertMessage,
      keepLocalClips,
      stashClipFiles: (key, files) => {
        if (key && files?.length) clipSendFilesRef.current.set(key, files);
      },
      onClipSaved: (localId, savedId) => {
        setClipView((current) => (current?.id === localId ? { ...current, id: savedId } : current));
      },
      nextId: () => {
        localSeq.current += 1;
        return `local-${Date.now()}-${localSeq.current}`;
      },
    });
  };

  const retrySend = (localId) => {
    if (retryChatClip(localId, {
      setPending,
      pendingRef,
      messagesRef,
      setMessages,
      upsertMessage,
      keepLocalClips,
      stashClipFiles: (key, files) => {
        if (key && files?.length) clipSendFilesRef.current.set(key, files);
      },
      onClipSaved: (localId, savedId) => {
        setClipView((current) => (current?.id === localId ? { ...current, id: savedId } : current));
      },
    })) return;
    const row = pendingRef.current.find((item) => item.id === localId);
    if (row?.voice) {
      if (row.status === 'failed') void deliverVoice(row);
      return;
    }
    const photoFiles = photoFilesRef.current.get(localId);
    if (photoFiles?.length) {
      if (row?.status === 'failed') void sendPhotos(photoFiles, localId);
      return;
    }
    let text = '';
    let replyTo = null;
    let animationId = '';
    let gif = '';
    setPending((current) => current.map((row) => {
      if (row.id !== localId) return row;
      text = row.text;
      replyTo = row.replyTo || null;
      animationId = row.animationId || '';
      gif = row.gif || '';
      return { ...row, status: 'sending' };
    }));
    if (text) deliver(localId, text, replyTo, animationId, gif);
  };

  const shownMessages = useMemo(() => (
    [...messages, ...pending]
      .map((item) => keepReply(item))
      .sort((left, right) => (
        new Date(left.createdAt || 0).getTime() - new Date(right.createdAt || 0).getTime()
      ))
  ), [messages, pending]);

  const gallery = Array.isArray(photoView?.gallery) && photoView.gallery.length ? photoView.gallery : null;
  const galleryAt = gallery
    ? Math.min(Math.max(0, Number(photoView.index) || 0), gallery.length - 1)
    : 0;
  const viewedPhoto = photoView
    ? shownMessages.find((row) => sameId(row.id, gallery ? gallery[galleryAt].messageId : photoView.id))
    : null;
  const liveShots = gallery ? [] : viewablePhotos(viewedPhoto);
  const viewedShots = gallery
    ? gallery.map((shot) => shot.url)
    : (liveShots.length ? liveShots : (photoView?.photos || []));
  const viewedMine = viewedPhoto ? sameId(viewedPhoto.senderId, profile?.id) : (gallery ? gallery[galleryAt].mine === true : photoView?.mine === true);
  const viewedRemote = gallery
    ? (gallery[galleryAt].remotePhotos || [])
    : (Array.isArray(viewedPhoto?.photos) && viewedPhoto.photos.length ? viewedPhoto.photos : (photoView?.remotePhotos || []));
  const clipGallery = Array.isArray(clipView?.gallery) && clipView.gallery.length ? clipView.gallery : null;
  const clipGalleryAt = clipGallery
    ? Math.min(Math.max(0, Number(clipView.index) || 0), clipGallery.length - 1)
    : 0;
  const viewedClip = clipView
    ? shownMessages.find((row) => sameId(row.id, clipGallery ? clipGallery[clipGalleryAt].messageId : clipView.id))
      || pending.find((row) => sameId(row.id, clipGallery ? clipGallery[clipGalleryAt].messageId : clipView.id))
    : null;
  const viewedClips = clipGallery
    ? clipGallery.map((shot) => ({
      url: shot.url,
      poster: shot.poster || shot.preview || shot.url,
      duration: shot.duration,
      width: 0,
      height: 0,
    }))
    : viewableClips(viewedClip || clipView);
  const viewedClipMine = viewedClip
    ? sameId(viewedClip.senderId, profile?.id)
    : (clipGallery ? clipGallery[clipGalleryAt].mine === true : clipView?.mine === true);

  const reportTyping = (active) => {
    if (!isLoggedIn || !userId || blockedMe) return;
    const now = Date.now();
    if (active) {
      if (typingSentRef.current && now - typingPingRef.current < 1200) return;
      typingSentRef.current = true;
      typingPingRef.current = now;
      signalChatTyping(userId, true).catch(() => {});
      return;
    }
    if (!typingSentRef.current) return;
    typingSentRef.current = false;
    typingPingRef.current = 0;
    signalChatTyping(userId, false).catch(() => {});
  };

  useEffect(() => () => {
    if (typingSentRef.current && userId) signalChatTyping(userId, false).catch(() => {});
  }, [userId]);

  const headerRgb = headerColor || HEADER_FALLBACK;

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--chat-header-rgb', `${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b}`);
    return undefined;
  }, [headerRgb.r, headerRgb.g, headerRgb.b]);

  const notice = !authReady || !ready
    ? ''
    : !isLoggedIn
      ? (lang === 'ru' ? 'Войдите, чтобы открыть чат' : 'Suhbatni ochish uchun hisobingizga kiring')
      : !peer
        ? (lang === 'ru' ? 'Чат не открылся' : 'Suhbat ochilmadi')
        : '';

  const mediaViewers = (nested) => (
    <>
      {viewedShots.length ? (
        <ChatPhotoViewer
          ref={photoUiRef}
          nested={nested}
          photos={viewedShots}
          index={photoView.index}
          messageId={photoView.id}
          origin={photoView.origin || null}
          onIndex={(index) => setPhotoView((current) => {
            if (!current) return current;
            const shot = current.gallery?.[index];
            if (!shot) return { ...current, index };
            return {
              ...current,
              index,
              id: shot.messageId,
              mine: shot.mine === true,
              sentAt: shot.sentAt || '',
              remotePhotos: shot.remotePhotos || [],
            };
          })}
          mine={viewedMine}
          personName={viewedMine ? (profile?.name || '') : (peer?.name || '')}
          avatar={viewedMine ? (profile?.avatar || '') : (peer?.avatar || '')}
          sentAt={viewedPhoto?.createdAt || photoView?.sentAt || ''}
          selfId={profile?.id}
          remotePhotos={viewedRemote}
          onSharePhotos={(ids, photos) => Promise.all(
            ids.map((id) => sendChatMessage(id, '', null, '', '', null, photos))
          )}
          lang={lang}
          onClose={() => {
            setPhotoDeleteOpen(false);
            setPhotoView(null);
          }}
          onReply={() => {
            const source = viewedPhoto;
            if (!source) return false;
            const shot = viewedShots[Math.min(Math.max(0, photoView.index), Math.max(0, viewedShots.length - 1))];
            return beginReply(shot ? { ...source, photoLocal: [shot] } : source);
          }}
          deleteOpen={photoDeleteOpen}
          onDelete={() => setPhotoDeleteOpen(true)}
          onDeleteClose={() => setPhotoDeleteOpen(false)}
        />
      ) : null}
      {clipView && viewedClips.length ? (
        <ChatClipViewer
          nested={nested}
          clips={viewedClips}
          index={clipView.index}
          messageId={clipView.id}
          origin={clipView.origin || null}
          onIndex={(index) => setClipView((current) => {
            if (!current) return current;
            const next = current.gallery?.[index];
            return {
              ...current,
              index,
              id: next?.messageId || current.id,
              mine: next ? next.mine === true : current.mine,
            };
          })}
          mine={viewedClipMine}
          personName={viewedClipMine ? (profile?.name || '') : (peer?.name || '')}
          avatar={viewedClipMine ? (profile?.avatar || '') : (peer?.avatar || '')}
          sentAt={viewedClip?.createdAt || clipView?.sentAt || ''}
          selfId={profile?.id}
          lang={lang}
          onClose={() => {
            setClipDeleteOpen(false);
            setClipView(null);
          }}
          onShareClips={(ids, clips) => Promise.all(
            ids.map((id) => sendChatClips(id, clips))
          )}
          onReply={() => {
            if (!viewedClip) return false;
            return beginReply(viewedClip);
          }}
          deleteOpen={clipDeleteOpen}
          onDelete={() => setClipDeleteOpen(true)}
          onDeleteClose={() => setClipDeleteOpen(false)}
        />
      ) : null}
      {playing?.url ? (
        <ChatVideoPlayer
          nested={nested}
          url={playing.url}
          start={playing.start}
          duration={playing.duration}
          viewOnce={playing.viewOnce}
          mine={playing.mine}
          senderName={playing.mine ? (profile?.name || '') : (peer?.name || '')}
          senderAvatar={playing.mine ? (profile?.avatar || '') : (peer?.avatar || '')}
          lang={lang}
          burst={videoBurst}
          onMarkReply={() => {
            if (!playing?.id || String(playing.id).startsWith('local-')) return;
            const source = messages.find((row) => sameId(row.id, playing.id)) || {
              id: playing.id,
              senderId: playing.senderId,
              text: playing.text,
              video: { url: playing.url, start: playing.start, duration: playing.duration },
            };
            beginReply(source);
          }}
          onSendReply={(text) => {
            const body = String(text || '').trim();
            if (!body || !playing?.id || String(playing.id).startsWith('local-')) return;
            const source = messages.find((row) => sameId(row.id, playing.id)) || {
              id: playing.id,
              senderId: playing.senderId,
              text: playing.text,
              video: { url: playing.url, start: playing.start, duration: playing.duration },
            };
            const reply = replyFrom(source);
            if (!reply) return;
            sendNow(body, reply);
            setReplyTarget(null);
          }}
          onReact={(emoji) => {
            if (!playing?.id) return;
            reactToMessage(playing.id, emoji);
            setVideoBurst({ char: String(emoji?.char || ''), token: Date.now() });
          }}
          onMoreEmoji={() => setVideoEmojiOpen(true)}
          onRecord={() => setVideoOpen(true)}
          coverOpen={videoEmojiOpen}
          onCoverBack={() => {
            if (reactionUiRef.current?.close) {
              reactionUiRef.current.close();
              return;
            }
            setVideoEmojiOpen(false);
          }}
          onClose={() => {
            setVideoEmojiOpen(false);
            setVideoBurst(null);
            setPlaying(null);
          }}
          onWatched={() => {
            const id = playing.id;
            if (!id || String(id).startsWith('local-')) return;
            window.requestAnimationFrame(() => {
              viewChatVideo(id)
                .then(() => {
                  dropChatVideoFile(id);
                  flyMessageAwayRef.current(id);
                })
                .catch((err) => {
                  if (err?.status === 404) {
                    dropChatVideoFile(id);
                    flyMessageAwayRef.current(id);
                  }
                });
            });
          }}
        />
      ) : null}
    </>
  );

  return (
    <section
      ref={chatRef}
      className={`chat ${textLookClass(textChoice.look)}`.trim()}
      style={{
        backgroundColor: `rgb(${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b})`,
        ...(backgroundImage ? { backgroundImage: `url(${backgroundImage})` } : {}),
        ...bubbleVars(bubbles),
        ...textVars(textChoice),
        '--chat-header-rgb': `${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b}`,
        '--chat-header-fill': `rgba(${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b}, ${HEADER_ALPHA})`,
        '--chat-header-pill': `rgba(${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b}, ${HEADER_PILL_ALPHA})`,
        '--chat-header-shadow': `rgba(${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b}, ${HEADER_SHADOW_ALPHA})`,
        '--chat-header-ring': `rgb(${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b})`,
      }}
      aria-label={peer?.name || (lang === 'ru' ? 'Чат' : 'Suhbat')}
    >
      <ChatHeader
        lang={lang}
        peer={peer}
        onBack={() => {
          if (showMedia) {
            releaseMedia();
            return;
          }
          if (showMute) {
            releaseMute();
            return;
          }
          if (threadDeleteOpen) {
            if (!threadDeleteBusy) {
              releaseThreadDelete();
              setThreadDeleteOpen(false);
            }
            return;
          }
          if (blockOpen) {
            if (!blockBusy) setBlockOpen(false);
            return;
          }
          navigate(-1);
        }}
        online={peerOnline && !blockedMe}
        blockedMe={blockedMe}
        blockedByMe={blockedByMe}
        onMenuSelect={(action) => {
          if (action === 'profile') {
            const id = String(peer?.id || userId || '').trim();
            if (!id) return;
            const toChannel = peer?.kind === 'channel' || !/^[a-f0-9]{24}$/i.test(id);
            navigate(toChannel
              ? `/channel/${encodeURIComponent(id)}`
              : `/user/${encodeURIComponent(id)}`);
            return;
          }
          if (action === 'background') setShowChatSettings(true);
          if (action === 'mute') {
            setMuteClosing(false);
            setShowMute(true);
          }
          if (action === 'media') {
            setMediaClosing(false);
            setShowMedia(true);
          }
          if (action === 'clear') setThreadDeleteOpen(true);
          if (action === 'block') setBlockOpen(true);
          if (action === 'unblock') {
            if (blockBusy || !userId) return;
            setBlockBusy(true);
            unblockChatUser(userId)
              .then((data) => {
                setBlockedByMe(false);
                setBlockedMe(data?.blockedMe === true);
                return load();
              })
              .finally(() => setBlockBusy(false));
          }
        }}
      />
      {showMedia ? (
        <ChatMediaModal
          lang={lang}
          peerName={peer?.name || ''}
          peerUsername={peer?.username || ''}
          selfId={profile?.id || ''}
          messages={shownMessages}
          closing={mediaClosing}
          layer={
            viewedShots.length || (clipView && viewedClips.length) || playing?.url
              ? mediaViewers(true)
              : null
          }
          onClose={releaseMedia}
          onOpenVideo={(item, origin, gallery) => {
            if (item?.variant === 'note') {
              const row = shownMessages.find((message) => sameId(message.id, item.messageId));
              const source = row?.video?.playback || row?.video?.url || item.url;
              const local = String(source || '').startsWith('blob:');
              if (!source || row?.uploading || row?.downloadProgress != null) return;
              if (row && !sameId(row.senderId, profile?.id) && !row.video?.playback && !local) return;
              setVideoBurst(null);
              setPlaying({
                id: item.messageId,
                url: source,
                start: Number(row?.video?.start || item.start) || 0,
                duration: Number(row?.video?.duration || item.duration) || 0,
                viewOnce: row?.video?.viewOnce === true,
                mine: item.mine === true,
                text: row?.text || '',
                senderId: row?.senderId,
              });
              return;
            }
            const list = (Array.isArray(gallery) ? gallery : [])
              .filter((row) => row?.variant === 'clip' && (row.url || row.poster));
            if (!list.length) return;
            const at = Math.max(0, list.findIndex((row) => row.id === item.id));
            const shot = list[at] || list[0];
            setClipView({
              id: shot.messageId,
              index: at,
              clips: list.map((row) => ({
                url: row.url,
                poster: row.poster || row.preview || row.url,
                duration: row.duration,
              })),
              gallery: list,
              mine: shot.mine === true,
              sentAt: shot.createdAt || '',
              origin: origin ? {
                ...origin,
                mediaIndex: at,
                mediaKey: shot.id,
                mediaKeys: list.map((row) => row.id),
              } : null,
            });
          }}
          onOpenPhoto={(messageId, index, origin, url, shots) => {
            const list = Array.isArray(shots) ? shots.filter((shot) => shot?.url) : [];
            if (list.length) {
              const at = list.findIndex((shot) => sameId(shot.messageId, messageId) && Number(shot.photoIndex) === Number(index));
              const start = at >= 0 ? at : 0;
              const shot = list[start];
              setPhotoView({
                id: shot.messageId,
                index: start,
                photos: list.map((item) => item.url),
                gallery: list,
                mine: shot.mine === true,
                sentAt: shot.sentAt || '',
                origin: {
                  ...(origin || {}),
                  mediaKey: `${shot.messageId}:${shot.photoIndex}`,
                  mediaIndex: start,
                  mediaKeys: list.map((item) => `${item.messageId}:${item.photoIndex}`),
                },
                remotePhotos: shot.remotePhotos || [],
              });
              return;
            }
            const item = shownMessages.find((row) => sameId(row.id, messageId));
            openPhotoView(item, index, origin, url);
          }}
          onExited={() => {
            setMediaClosing(false);
            setShowMedia(false);
          }}
        />
      ) : null}
      {showMute ? (
        <ChatMuteModal
          lang={lang}
          peerName={peer?.name || ''}
          closing={muteClosing}
          onClose={releaseMute}
          onExited={() => {
            setMuteClosing(false);
            setShowMute(false);
          }}
        />
      ) : null}
      <ChatPinnedBar
        pins={pins}
        lang={lang}
        onJump={(id) => revealRepliedMessage(chatRef.current?.querySelector('.chat-thread'), id)}
      />
      <ChatThread
        messages={shownMessages}
        selfId={profile?.id}
        notice={notice}
        typing={peerTyping}
        lang={lang}
        onRetry={retrySend}
        onReply={beginReply}
        onHold={openHold}
        heldId={hold?.id || ''}
        peer={peer}
        pins={pins}
        selfName={profile?.name || ''}
        selfAvatar={profile?.avatar || ''}
        onClearReaction={clearReaction}
        onCancelUpload={cancelVideo}
        onDownloadVideo={downloadVideo}
        onOpenPhoto={(item, index, origin) => openPhotoView(item, index, origin)}
        onOpenClip={(item, index, origin) => openClipView(item, index, origin)}
        onOpenLinkImage={(url, origin) => openPhotoView(null, 0, origin, url)}
        onOpenVideo={(item) => {
          const source = item?.video?.playback || item?.video?.url;
          const mine = sameId(item?.senderId, profile?.id);
          const local = String(source || '').startsWith('blob:');
          if (!source || item.uploading || item.downloadProgress != null) return;
          if (!mine && !item.video?.playback && !local) return;
          setVideoBurst(null);
          setPlaying({
            id: item.id,
            url: source,
            start: Number(item.video.start) || 0,
            duration: Number(item.video.duration) || 0,
            viewOnce: item.video.viewOnce === true,
            mine,
            text: item.text || '',
            senderId: item.senderId,
          });
        }}
      />
      {peerTyping && !blockedMe ? (
        <div className="chat-typing" role="status" aria-label={lang === 'ru' ? 'Печатает' : 'Yozmoqda'}>
          <span className="chat-typing-dot" />
          <span className="chat-typing-dot" />
          <span className="chat-typing-dot" />
        </div>
      ) : null}
      {!ready ? (
        <div className="chat-composer-wrap" />
      ) : blockedByMe ? (
        <div className="chat-composer-wrap">
          <div className="chat-composer-lane">
            <div className="chat-composer is-blocked-actions">
              <button
                type="button"
                className="chat-composer-action"
                disabled={blockBusy}
                onClick={() => {
                  if (blockBusy || !userId) return;
                  setBlockBusy(true);
                  unblockChatUser(userId)
                    .then((data) => {
                      setBlockedByMe(false);
                      setBlockedMe(data?.blockedMe === true);
                      return load();
                    })
                    .finally(() => setBlockBusy(false));
                }}
              >
                <i className="fa-solid fa-lock-open" aria-hidden="true" />
                {lang === 'ru' ? 'Разблокировать' : 'Blokdan ochish'}
              </button>
              <button
                type="button"
                className="chat-composer-action is-danger"
                disabled={threadDeleteBusy}
                onClick={() => setThreadDeleteOpen(true)}
              >
                <i className="fa-solid fa-trash" aria-hidden="true" />
                {lang === 'ru' ? 'Удалить' : 'O‘chirish'}
              </button>
            </div>
          </div>
        </div>
      ) : blockedMe ? (
        <div className="chat-composer-wrap">
          <div className="chat-composer-lane">
            <div className="chat-composer is-blocked" role="status">
              <i className="fa-solid fa-ban" aria-hidden="true" />
              <span>
                {lang === 'ru'
                  ? 'Этот пользователь вас заблокировал'
                  : 'Bu foydalanuvchi sizni bloklagan'}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <ChatComposer
          key={userId}
          lang={lang}
          disabled={!isLoggedIn || !peer}
          onTyping={reportTyping}
          onSend={sendNow}
          onSendVoice={queueVoice}
          onSendAnimation={sendAnimation}
          onSendGif={sendGif}
          onSendSticker={sendSticker}
          reply={editTarget ? null : replyTarget}
          edit={editTarget}
          selfId={profile?.id}
          peerName={peer?.name}
          onCancelReply={() => setReplyTarget(null)}
          onCancelEdit={() => setEditTarget(null)}
          onCommitEdit={commitEdit}
          onOpenVideo={() => setVideoOpen(true)}
          onPickPhotos={(files) => {
            void sendPhotos(files);
          }}
          onPickClips={sendClips}
        />
      )}
      {showMedia ? null : mediaViewers(false)}
      {videoOpen ? (
        <ChatVideoRecorder
          lang={lang}
          peerName={peer?.name || ''}
          onClose={() => setVideoOpen(false)}
          onSend={sendVideo}
        />
      ) : null}
      {hold ? (
        <ChatMessageHold
          ref={holdUiRef}
          message={{
            ...hold,
            ...(messages.find((row) => row.id === hold.id)?.video ? { video: messages.find((row) => row.id === hold.id).video } : {}),
            ...(messages.find((row) => row.id === hold.id)?.photoLocal?.length ? { photos: messages.find((row) => row.id === hold.id).photoLocal } : {}),
            downloadProgress: messages.find((row) => row.id === hold.id)?.downloadProgress,
          }}
          anchor={hold.anchor}
          lang={lang}
          peerName={peer?.name || ''}
          selfId={profile?.id}
          shareUrl={(() => {
            const live = messages.find((row) => sameId(row.id, hold.id)) || hold;
            const photo = (Array.isArray(live.photos) ? live.photos : []).map((url) => remoteHttp(url?.url || url)).find(Boolean);
            if (photo) return photo;
            const clip = remoteHttp(clipCards(live.clips)[0]?.url);
            if (clip) return clip;
            return chatGifUrls(live.gif || '').find((url) => /^https?:\/\//i.test(url)) || '';
          })()}
          onSharePeople={shareHoldToPeople}
          onClose={releaseAll}
          onDownloadVideo={downloadVideo}
          onReply={() => {
            beginReply(hold);
            releaseAll();
          }}
          onCopy={copyHold}
          onPin={() => setPinOpen(true)}
          onUnpin={unpinHold}
          onEdit={() => {
            beginEdit(hold);
            releaseAll();
          }}
          onDelete={() => setDeleteOpen(true)}
          onPick={(emoji) => {
            reactToHold(emoji);
            releaseAll();
          }}
          onMore={() => setReactionOpen(true)}
        />
      ) : null}
      {(hold && reactionOpen) || videoEmojiOpen ? (
        <ChatReactionModal
          ref={reactionUiRef}
          lang={lang}
          onClose={() => {
            setReactionOpen(false);
            setVideoEmojiOpen(false);
          }}
          onPick={(emoji) => {
            if (videoEmojiOpen && playing?.id) {
              reactToMessage(playing.id, emoji);
              setVideoBurst({ char: String(emoji?.char || ''), token: Date.now() });
              setVideoEmojiOpen(false);
              return;
            }
            reactToHold(emoji);
            dismissHoldRef.current(releaseAll);
          }}
        />
      ) : null}
      {hold && pinOpen ? (
        <ChatPinMessageModal
          peerName={peer?.name}
          lang={lang}
          busy={pinBusy}
          onClose={() => setPinOpen(false)}
          onConfirm={confirmPin}
        />
      ) : null}
      {showChatSettings ? (
        <ChatSettingsModal
          closing={chatSettingsExiting}
          onClose={releaseChatSettings}
          onExited={() => {
            setChatSettingsExiting(false);
            setChatSettingsNested(false);
            setShowChatSettings(false);
          }}
          onNestedChange={setChatSettingsNested}
          closeColorRef={closeChatColorRef}
        />
      ) : null}
      {hold && deleteOpen ? (
        <ChatDeleteMessageModal
          peerName={peer?.name}
          lang={lang}
          busy={deleteBusy}
          onClose={() => setDeleteOpen(false)}
          onConfirm={confirmDelete}
        />
      ) : null}
      {photoView && photoDeleteOpen ? (
        <ChatDeleteMessageModal
          peerName={peer?.name}
          lang={lang}
          busy={deleteBusy}
          front
          onClose={() => setPhotoDeleteOpen(false)}
          onConfirm={confirmPhotoDelete}
        />
      ) : null}
      {clipView && clipDeleteOpen ? (
        <ChatDeleteMessageModal
          peerName={peer?.name}
          lang={lang}
          busy={deleteBusy}
          front
          onClose={() => setClipDeleteOpen(false)}
          onConfirm={confirmClipDelete}
        />
      ) : null}
      {blockOpen ? (
        <ChatBlockModal
          lang={lang}
          name={peer?.name}
          busy={blockBusy}
          onClose={() => {
            if (blockBusy) return;
            setBlockOpen(false);
          }}
          onConfirm={() => {
            if (blockBusy || !userId) return;
            setBlockBusy(true);
            blockChatUser(userId)
              .then((data) => {
                setBlockedByMe(true);
                setBlockedMe(data?.blockedMe === true);
                setBlockOpen(false);
              })
              .finally(() => setBlockBusy(false));
          }}
        />
      ) : null}
      {threadDeleteOpen ? (
        <ChatDeleteMessageModal
          peerName={peer?.name}
          lang={lang}
          busy={threadDeleteBusy}
          title={lang === 'ru' ? 'Удалить чат' : 'Chatni o‘chirish'}
          question={lang === 'ru' ? 'Вы действительно хотите удалить чат?' : 'Haqiqatdan ham chatni o‘chirmoqchimisiz?'}
          onClose={() => {
            if (threadDeleteBusy) return;
            releaseThreadDelete();
            setThreadDeleteOpen(false);
          }}
          onConfirm={confirmThreadDelete}
        />
      ) : null}
    </section>
  );
};

export default Chat;
