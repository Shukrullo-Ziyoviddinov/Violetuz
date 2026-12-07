import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../context/AuthContext';
import {
  fetchGroup,
  fetchGroupMessages,
  sendGroupMessageRequest,
  sendGroupVoiceRequest,
  viewGroupVideoRequest,
} from '../../../api/groupsApi';
import { requestPresign, putFileToR2, deleteUpload, downloadRemoteFile } from '../../../api/uploadsApi';
import {
  saveChatVoiceFile,
  saveChatVideoFile,
  readChatVideoFile,
  dropChatVideoFile,
  captureChatPoster,
  readChatVideoStill,
  saveChatVideoStill,
  dropChatVideoStill,
  frameLooksBlank,
  stillWasMissed,
  rememberStillMiss,
  captureRemoteStill,
  saveChatPhotoFiles,
  readChatPhotoFiles,
  saveChatClipFiles,
  readChatClipFiles,
} from '../Chat/chatVideoFile';
import { clipCards } from '../Chat/ChatClipFan';
import { prepareChatClip, uploadChatClip } from '../Chat/chatClipUpload';
import { bubbleVars, readBubbleChoice } from '../Chat/chatBubbles';
import { readWallpaper } from '../Chat/chatWallpaper';
import ChatComposer from '../Chat/ChatComposer';
import ChatVideoRecorder from '../Chat/ChatVideoRecorder';
import ChatVideoPlayer from '../Chat/ChatVideoPlayer';
import ChatPhotoViewer from '../Chat/ChatPhotoViewer';
import ChatClipViewer from '../Chat/ChatClipViewer';
import GroupChatHeader from './GroupChatHeader';
import GroupChatThread from './GroupChatThread';
import '../Chat/Chat.css';
import './GroupChatRoom.css';

const HEADER_FALLBACK = { r: 20, g: 16, b: 31 };
const HEADER_ALPHA = 0.8;
const HEADER_PILL_ALPHA = 0.92;
const HEADER_SHADOW_ALPHA = 0.35;
const PHOTO_MAX = 10;
const CLIP_MAX = 10;
const PHOTO_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
};

const sameId = (left, right) =>
  String(left || '').trim().toLowerCase() === String(right || '').trim().toLowerCase();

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

const viewablePhotos = (item) => {
  const remote = (Array.isArray(item?.photos) ? item.photos : [])
    .map((url) => String(url || '').trim())
    .filter(Boolean);
  const local = Array.isArray(item?.photoLocal) ? item.photoLocal : [];
  if (!remote.length) return local.map((url) => String(url || '').trim()).filter(Boolean);
  return remote.map((url, index) => String(local[index] || '').trim() || url);
};

const viewableClips = (item) => {
  const cards = clipCards(item?.clips);
  const local = Array.isArray(item?.clipLocal) ? item.clipLocal : [];
  return cards.map((clip, index) => ({
    ...clip,
    url: String(local[index] || '').trim() || clip.url,
  }));
};

const GroupChatRoom = ({ groupId, seed = null }) => {
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const { isLoggedIn, authReady, profile } = useAuth();
  const lang = String(i18n.language || '').startsWith('ru') ? 'ru' : 'uz';
  const wallpaper = readWallpaper();
  const headerRgb = wallpaper.color || HEADER_FALLBACK;
  const roomRef = useRef(null);
  const threadRef = useRef(null);
  const [group, setGroup] = useState(seed);
  const [ready, setReady] = useState(Boolean(seed?.id));
  const [failed, setFailed] = useState(false);
  const [messages, setMessages] = useState([]);
  const [bubbles, setBubbles] = useState(readBubbleChoice);
  const [videoOpen, setVideoOpen] = useState(false);
  const [playing, setPlaying] = useState(null);
  const [photoView, setPhotoView] = useState(null);
  const [clipView, setClipView] = useState(null);
  const voiceUploadsRef = useRef(new Map());
  const videoUploadsRef = useRef(new Map());
  const videoHydrateRef = useRef(new Set());
  const videoFetchesRef = useRef(new Set());
  const photoHydrateRef = useRef(new Set());
  const clipHydrateRef = useRef(new Set());
  const photoSendFilesRef = useRef(new Map());
  const clipSendFilesRef = useRef(new Map());
  const messagesRef = useRef([]);
  const localSeq = useRef(0);

  const selfId = profile?.id || '';
  messagesRef.current = messages;

  const pinBottom = () => {
    const node = threadRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  };

  useEffect(() => {
    if (!authReady || !isLoggedIn || !groupId) {
      setReady(true);
      return undefined;
    }
    let alive = true;
    fetchGroup(groupId)
      .then((row) => {
        if (!alive) return;
        setGroup(row);
        setFailed(false);
      })
      .catch(() => {
        if (!alive) return;
        setGroup(null);
        setFailed(true);
      })
      .finally(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, [authReady, isLoggedIn, groupId, seed?.id]);

  useEffect(() => {
    if (!authReady || !isLoggedIn || !group?.id || failed) return undefined;
    let alive = true;
    fetchGroupMessages(group.id)
      .then((rows) => {
        if (!alive) return;
        setMessages((current) => {
          const prevById = new Map(current.map((row) => [row.id, row]));
          const locals = current.filter((row) => String(row.id || '').startsWith('local-'));
          const merged = (Array.isArray(rows) ? rows : []).map((row) => {
            const previous = prevById.get(row.id);
            if (!previous) return row;
            return {
              ...row,
              ...(previous.downloadProgress != null ? { downloadProgress: previous.downloadProgress } : {}),
              ...(previous.photoLocal?.length ? { photoLocal: previous.photoLocal, photoCaching: false } : {}),
              ...(previous.clipLocal?.length ? { clipLocal: previous.clipLocal } : {}),
              ...(row.video?.url ? {
                video: {
                  ...row.video,
                  ...(previous.video?.playback ? { playback: previous.video.playback } : {}),
                  ...(previous.video?.still ? { still: previous.video.still } : {}),
                },
              } : {}),
            };
          });
          return locals.length ? [...merged, ...locals] : merged;
        });
      })
      .catch(() => {
        if (!alive) return;
        setMessages([]);
      });
    return () => {
      alive = false;
    };
  }, [authReady, isLoggedIn, group?.id, failed]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--chat-header-rgb', `${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b}`);
    return undefined;
  }, [headerRgb.r, headerRgb.g, headerRgb.b]);

  useLayoutEffect(() => {
    const root = roomRef.current;
    if (!root) return undefined;
    const header = root.querySelector('.chat-header');
    const composer = root.querySelector('.chat-composer-wrap');
    const apply = () => {
      root.style.setProperty('--chat-header-height', `${header?.offsetHeight || 0}px`);
      root.style.setProperty('--chat-overlay-top', `${header?.offsetHeight || 0}px`);
      root.style.setProperty('--chat-overlay-bottom', `${composer?.offsetHeight || 0}px`);
    };
    apply();
    if (typeof ResizeObserver !== 'function') return undefined;
    const observer = new ResizeObserver(apply);
    if (header) observer.observe(header);
    if (composer) observer.observe(composer);
    return () => observer.disconnect();
  }, [group?.id, ready, failed]);

  useEffect(() => {
    pinBottom();
  }, [messages.length]);

  useEffect(() => {
    const onBubbles = (event) => {
      if (event.detail?.outgoing && event.detail?.incoming) setBubbles(event.detail);
    };
    window.addEventListener('violet-chat-bubbles', onBubbles);
    return () => window.removeEventListener('violet-chat-bubbles', onBubbles);
  }, []);

  const postMessage = useCallback(async (payload) => {
    if (!groupId || !isLoggedIn) return;
    try {
      const row = await sendGroupMessageRequest(groupId, payload);
      if (!row?.id) return;
      setMessages((current) => {
        if (current.some((item) => item.id === row.id)) return current;
        return [...current, row];
      });
    } catch {
      // Composer o‘z matnini tozalagan; xato keyingi qadamda ko‘rsatiladi.
    }
  }, [groupId, isLoggedIn]);

  const queueVoice = useCallback((blob, draftId, duration) => {
    if (!groupId || !isLoggedIn || !blob) return;
    const localId = `local-voice-${draftId}`;
    const row = {
      id: localId,
      senderId: selfId,
      groupId,
      text: '',
      createdAt: new Date().toISOString(),
      voice: { duration, blob },
      status: 'sending',
    };
    setMessages((current) => [...current, row]);

    const deliver = async () => {
      const uploads = voiceUploadsRef.current;
      if (uploads.has(localId)) return;
      const controller = new AbortController();
      uploads.set(localId, controller);
      try {
        const bytes = new Blob([
          `${String(selfId).toLowerCase()}:${String(groupId).toLowerCase()}:${draftId}:`,
          blob,
        ]);
        const digest = await crypto.subtle.digest('SHA-256', await bytes.arrayBuffer());
        const voiceMessageId = Array.from(new Uint8Array(digest, 0, 12), (byte) =>
          byte.toString(16).padStart(2, '0')).join('');
        if (controller.signal.aborted) return;
        setMessages((current) => current.map((item) => (
          item.id === localId ? { ...item, voiceMessageId } : item
        )));
        const saved = await sendGroupVoiceRequest(groupId, blob, draftId, controller.signal);
        if (controller.signal.aborted) return;
        void saveChatVoiceFile(saved.id, blob, saved.voice?.url);
        setMessages((current) => current
          .filter((item) => item.id !== localId)
          .concat([{ ...saved, voice: { ...saved.voice, blob } }]));
      } catch (error) {
        if (controller.signal.aborted) return;
        setMessages((current) => current.map((item) => (
          item.id === localId
            ? { ...item, status: 'failed', sendError: error.userMessage }
            : item
        )));
      } finally {
        if (uploads.get(localId) === controller) uploads.delete(localId);
      }
    };
    void deliver();
  }, [groupId, isLoggedIn, selfId]);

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

  const downloadVideo = async (item) => {
    const id = item?.id;
    const source = String(item?.video?.url || '');
    if (!id || !source || videoFetchesRef.current.has(id)) return '';
    if (item.video?.playback || source.startsWith('blob:')) return item.video?.playback || source;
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
      return playback;
    } catch {
      setMessages((current) => current.map((row) => (
        row.id === id ? { ...row, downloadProgress: undefined } : row
      )));
      return '';
    } finally {
      videoFetchesRef.current.delete(id);
    }
  };

  const putPhotoLocal = (id, urls) => {
    setMessages((current) => current.map((row) => {
      if (row.id !== id) return row;
      const previous = Array.isArray(row.photoLocal) ? row.photoLocal : [];
      if (previous.length === urls.length && previous.every((url, index) => url === urls[index])) {
        return { ...row, photoCaching: false };
      }
      previous.forEach((url) => {
        if (!urls.includes(url) && String(url).startsWith('blob:')) URL.revokeObjectURL(url);
      });
      return { ...row, photoLocal: urls, photoCaching: false };
    }));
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

  useEffect(() => {
    messages.forEach((item) => {
      if (item.video?.url && !item.video.playback && !String(item.video.url).startsWith('blob:')) {
        void attachSavedVideo(item.id);
      }
      if (item.photos?.length && !item.photoLocal?.length) void attachSavedPhotos(item);
      if (item.clips?.length && !item.clipLocal?.length) void attachSavedClips(item);
    });
  }, [messages]);

  const cancelVideoUpload = useCallback((id) => {
    const job = videoUploadsRef.current.get(id);
    job?.controller?.abort();
    if (job?.preview) URL.revokeObjectURL(job.preview);
    if (job?.uploaded && job.publicUrl) deleteUpload({ url: job.publicUrl }).catch(() => {});
    if (job?.posterUrl) deleteUpload({ url: job.posterUrl }).catch(() => {});
    videoUploadsRef.current.delete(id);
    setMessages((current) => current.filter((row) => row.id !== id));
  }, []);

  const sendVideo = useCallback(async (clip) => {
    const blob = clip?.blob;
    if (!blob || !isLoggedIn || !groupId) return;
    const rawType = String(clip.type || blob.type || 'video/webm').split(';')[0].trim().toLowerCase();
    const contentType = ['video/mp4', 'video/webm', 'video/quicktime'].includes(rawType)
      ? rawType
      : 'video/webm';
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
    setMessages((current) => [...current, {
      id: localId,
      senderId: selfId,
      groupId,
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
      await putFileToR2(presign.uploadUrl, file, presign.headers || { 'Content-Type': contentType }, {
        signal: controller.signal,
        onProgress: (ratio) => {
          const progress = Math.min(99, Math.round((Number(ratio) || 0) * 100));
          setMessages((current) => current.map((row) => (
            row.id === localId ? { ...row, progress } : row
          )));
        },
      });
      if (controller.signal.aborted || !videoUploadsRef.current.has(localId)) return;
      job.uploaded = true;
      setMessages((current) => current.map((row) => (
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
      const saved = await sendGroupMessageRequest(groupId, {
        video: {
          url: presign.publicUrl,
          duration,
          start,
          viewOnce,
          ...(poster ? { poster } : {}),
        },
      });
      if (!saved?.id) throw new Error('Video saqlanmadi');
      saveChatVideoFile(saved.id, blob);
      if (posterBlob?.size) saveChatVideoStill(saved.id, posterBlob);
      videoUploadsRef.current.delete(localId);
      setMessages((current) => current
        .filter((row) => row.id !== localId)
        .concat([{
          ...saved,
          video: {
            ...(saved.video || {}),
            playback: preview,
            ...(posterBlob?.size ? { still: URL.createObjectURL(posterBlob) } : {}),
          },
        }]));
    } catch (err) {
      const job = videoUploadsRef.current.get(localId);
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      if (job?.uploaded && job.publicUrl) deleteUpload({ url: job.publicUrl }).catch(() => {});
      if (job?.posterUrl) deleteUpload({ url: job.posterUrl }).catch(() => {});
      if (job) job.saving = false;
      setMessages((current) => current.map((row) => (
        row.id === localId ? { ...row, uploading: false, failed: true } : row
      )));
    }
  }, [groupId, isLoggedIn, selfId]);

  const sendPhotos = useCallback(async (files) => {
    const picked = Array.from(files || []).filter(Boolean).slice(0, PHOTO_MAX);
    if (!picked.length || !isLoggedIn || !groupId) return;
    const localId = `local-${Date.now()}-${localSeq.current + 1}`;
    localSeq.current += 1;
    const previews = picked.map((file) => URL.createObjectURL(file));
    setMessages((current) => [...current, {
      id: localId,
      senderId: selfId,
      groupId,
      text: '',
      photos: previews,
      photoLocal: previews,
      createdAt: new Date().toISOString(),
      status: 'sending',
    }]);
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
      photoSendFilesRef.current.set(uploaded.join('|'), readyFiles);
      const saved = await sendGroupMessageRequest(groupId, { photos: uploaded });
      if (!saved?.id) throw new Error('Rasm saqlanmadi');
      photoSendFilesRef.current.delete(uploaded.join('|'));
      await saveChatPhotoFiles(saved.id, readyFiles);
      photoHydrateRef.current.add(saved.id);
      const photoLocal = readyFiles.map((blob) => URL.createObjectURL(blob));
      previews.forEach((url) => {
        if (String(url).startsWith('blob:')) URL.revokeObjectURL(url);
      });
      setMessages((current) => current
        .filter((row) => row.id !== localId)
        .concat([{
          ...saved,
          photos: saved.photos?.length ? saved.photos : uploaded,
          photoLocal,
        }]));
    } catch {
      uploaded.forEach((url) => deleteUpload({ url }).catch(() => {}));
      setMessages((current) => current.map((row) => (
        row.id === localId ? { ...row, status: 'failed' } : row
      )));
    }
  }, [groupId, isLoggedIn, selfId]);

  const sendClips = useCallback(async (files) => {
    const picked = Array.from(files || []).filter(Boolean).slice(0, CLIP_MAX);
    if (!picked.length || !isLoggedIn || !groupId) return;
    const prepared = [];
    for (const file of picked) {
      try {
        prepared.push(await prepareChatClip(file));
      } catch {
        /* O‘qilmagan video tashlab yuboriladi. */
      }
    }
    if (!prepared.length) return;
    const wide = prepared.filter((clip) => clip.wide);
    const tall = prepared.filter((clip) => !clip.wide);
    const groups = [tall, wide].filter((bunch) => bunch.length);
    for (const bunch of groups) {
      const localId = `local-${Date.now()}-${localSeq.current + 1}`;
      localSeq.current += 1;
      const playbacks = bunch.map((clip) => URL.createObjectURL(clip.file));
      const clips = bunch.map((clip, index) => ({
        url: playbacks[index],
        poster: clip.posterUrl,
        width: clip.width,
        height: clip.height,
        duration: clip.duration,
      }));
      setMessages((current) => [...current, {
        id: localId,
        senderId: selfId,
        groupId,
        text: '',
        clips,
        clipLocal: playbacks,
        createdAt: new Date().toISOString(),
        status: 'sending',
      }]);
      const uploaded = [];
      const blobs = bunch.map((clip) => clip.file).filter((blob) => blob instanceof Blob && blob.size);
      try {
        for (const clip of bunch) {
          uploaded.push(await uploadChatClip(clip));
        }
        const key = uploaded.map((item) => item.url).join('|');
        clipSendFilesRef.current.set(key, blobs);
        const saved = await sendGroupMessageRequest(groupId, { clips: uploaded });
        if (!saved?.id) throw new Error('Video saqlanmadi');
        clipHydrateRef.current.add(saved.id);
        await saveChatClipFiles(saved.id, blobs);
        const clipLocal = blobs.map((blob) => URL.createObjectURL(blob));
        playbacks.forEach((url) => {
          if (String(url).startsWith('blob:')) URL.revokeObjectURL(url);
        });
        bunch.forEach((clip) => {
          if (String(clip.posterUrl || '').startsWith('blob:')) URL.revokeObjectURL(clip.posterUrl);
        });
        setMessages((current) => current
          .filter((row) => row.id !== localId)
          .concat([{
            ...saved,
            clips: saved.clips?.length ? saved.clips : uploaded,
            clipLocal,
          }]));
      } catch {
        uploaded.forEach((clip) => {
          deleteUpload({ url: clip.url }).catch(() => {});
          deleteUpload({ url: clip.poster }).catch(() => {});
        });
        setMessages((current) => current.map((row) => (
          row.id === localId ? { ...row, status: 'failed' } : row
        )));
      }
    }
  }, [groupId, isLoggedIn, selfId]);

  const memberOf = (id) =>
    (group?.members || []).find((person) => sameId(person.id, id)) || {};

  const openPhotoView = (item, index, origin) => {
    const photos = viewablePhotos(item);
    if (!photos.length) return;
    void attachSavedPhotos(item);
    setPhotoView({
      id: item.id,
      index: Math.min(Math.max(0, Number(index) || 0), photos.length - 1),
      photos,
      mine: sameId(item.senderId, selfId),
      sentAt: item.createdAt || '',
      origin: origin ? { ...origin, mediaIndex: Number(index) || 0 } : null,
      remotePhotos: (Array.isArray(item.photos) ? item.photos : [])
        .map((url) => String(url || '').trim())
        .filter((url) => url && !url.startsWith('blob:')),
      senderId: item.senderId,
    });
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
      mine: sameId(item.senderId, selfId),
      sentAt: item.createdAt || '',
      origin: origin ? { ...origin, mediaIndex: at } : null,
      senderId: item.senderId,
    });
  };

  const notice = !authReady || !ready
    ? ''
    : !isLoggedIn
      ? (lang === 'ru' ? 'Войдите, чтобы открыть группу' : 'Guruhni ochish uchun hisobingizga kiring')
      : failed || !group
        ? (lang === 'ru' ? 'Группа не открылась' : 'Guruh ochilmadi')
        : '';

  const canCompose = Boolean(ready && isLoggedIn && group && !failed);
  const viewedPhoto = photoView
    ? messages.find((row) => sameId(row.id, photoView.id))
    : null;
  const viewedShots = viewedPhoto ? viewablePhotos(viewedPhoto) : (photoView?.photos || []);
  const photoSender = viewedPhoto || photoView;
  const photoPerson = photoSender?.mine || sameId(photoSender?.senderId, selfId)
    ? { name: profile?.name || '', avatar: profile?.avatar || '' }
    : memberOf(photoSender?.senderId);
  const viewedClipRow = clipView
    ? messages.find((row) => sameId(row.id, clipView.id))
    : null;
  const viewedClips = viewedClipRow ? viewableClips(viewedClipRow) : (clipView?.clips || []);
  const clipSender = viewedClipRow || clipView;
  const clipPerson = clipSender?.mine || sameId(clipSender?.senderId, selfId)
    ? { name: profile?.name || '', avatar: profile?.avatar || '' }
    : memberOf(clipSender?.senderId);

  return (
    <section
      ref={roomRef}
      className="chat group-chat"
      style={{
        backgroundColor: `rgb(${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b})`,
        ...(wallpaper.image ? { backgroundImage: `url(${wallpaper.image})` } : {}),
        ...bubbleVars(bubbles),
        '--chat-header-rgb': `${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b}`,
        '--chat-header-fill': `rgba(${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b}, ${HEADER_ALPHA})`,
        '--chat-header-pill': `rgba(${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b}, ${HEADER_PILL_ALPHA})`,
        '--chat-header-shadow': `rgba(${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b}, ${HEADER_SHADOW_ALPHA})`,
        '--chat-header-ring': `rgb(${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b})`,
      }}
      aria-label={group?.name || (lang === 'ru' ? 'Группа' : 'Guruh')}
    >
      <GroupChatHeader
        lang={lang}
        group={group}
        onBack={() => navigate(-1)}
        onMenuSelect={() => {}}
      />
      <div ref={threadRef} className="group-chat-thread">
        {notice ? <p className="group-chat-notice">{notice}</p> : (
          <GroupChatThread
            messages={messages}
            members={group?.members}
            selfId={selfId}
            groupId={group?.id}
            lang={lang}
            onOpenVideo={async (item) => {
              if (!item?.video || item.uploading || item.downloadProgress != null) return;
              const mine = String(item.senderId || '').toLowerCase() === String(selfId).toLowerCase();
              let source = item.video.playback
                || (String(item.video.url || '').startsWith('blob:') ? item.video.url : '');
              if (!source) {
                source = await downloadVideo(item);
              }
              if (!source) return;
              const sender = (group?.members || []).find((person) =>
                String(person.id) === String(item.senderId)) || {};
              setPlaying({
                id: item.id,
                url: source,
                start: Number(item.video.start) || 0,
                duration: Number(item.video.duration) || 0,
                viewOnce: item.video.viewOnce === true,
                mine,
                senderName: mine ? (profile?.name || '') : (sender.name || ''),
                senderAvatar: mine ? (profile?.avatar || '') : (sender.avatar || ''),
              });
            }}
            onDownloadVideo={downloadVideo}
            onOpenPhoto={openPhotoView}
            onOpenClip={openClipView}
            onCancelUpload={cancelVideoUpload}
          />
        )}
      </div>
      {canCompose ? (
        <ChatComposer
          key={groupId}
          lang={lang}
          disabled={!canCompose}
          selfId={selfId}
          onSend={(text) => postMessage({ text })}
          onSendAnimation={(item) => {
            const animationId = String(item?.id || '').trim();
            const name = String(item?.name || '').trim();
            if (!animationId || !name) return;
            postMessage({ text: name, animationId, animated: true });
          }}
          onSendGif={(item) => {
            const file = String(item?.file || '').trim();
            if (!file) return;
            postMessage({ gif: file, text: String(item?.name || '').trim() });
          }}
          onSendSticker={(item) => {
            const file = String(item?.file || '').trim();
            if (!file) return;
            postMessage({ sticker: file });
          }}
          onSendVoice={queueVoice}
          onPickPhotos={sendPhotos}
          onPickClips={sendClips}
          onOpenVideo={() => setVideoOpen(true)}
        />
      ) : null}
      {videoOpen ? (
        <ChatVideoRecorder
          lang={lang}
          peerName={group?.name || ''}
          onClose={() => setVideoOpen(false)}
          onSend={sendVideo}
        />
      ) : null}
      {playing?.url ? (
        <ChatVideoPlayer
          url={playing.url}
          start={playing.start}
          duration={playing.duration}
          viewOnce={playing.viewOnce}
          mine={playing.mine}
          senderName={playing.senderName}
          senderAvatar={playing.senderAvatar}
          lang={lang}
          onClose={() => setPlaying(null)}
          onWatched={() => {
            const id = playing.id;
            if (!id || String(id).startsWith('local-') || playing.mine || !playing.viewOnce) return;
            viewGroupVideoRequest(groupId, id)
              .then(() => {
                dropChatVideoFile(id);
                setMessages((current) => current.filter((row) => row.id !== id));
                setPlaying(null);
              })
              .catch(() => setPlaying(null));
          }}
        />
      ) : null}
      {photoView && viewedShots.length ? (
        <ChatPhotoViewer
          photos={viewedShots}
          index={photoView.index}
          messageId={photoView.id}
          origin={photoView.origin || null}
          onIndex={(index) => setPhotoView((current) => (current ? { ...current, index } : current))}
          mine={sameId(photoSender?.senderId, selfId) || photoView.mine === true}
          personName={photoPerson.name || ''}
          avatar={photoPerson.avatar || ''}
          sentAt={viewedPhoto?.createdAt || photoView.sentAt || ''}
          selfId={profile?.id}
          remotePhotos={photoView.remotePhotos || []}
          lang={lang}
          onReply={() => false}
          onClose={() => setPhotoView(null)}
        />
      ) : null}
      {clipView && viewedClips.length ? (
        <ChatClipViewer
          clips={viewedClips}
          index={clipView.index}
          messageId={clipView.id}
          origin={clipView.origin || null}
          onIndex={(index) => setClipView((current) => (current ? { ...current, index } : current))}
          mine={sameId(clipSender?.senderId, selfId) || clipView.mine === true}
          personName={clipPerson.name || ''}
          avatar={clipPerson.avatar || ''}
          sentAt={viewedClipRow?.createdAt || clipView.sentAt || ''}
          selfId={profile?.id}
          lang={lang}
          onReply={() => false}
          onClose={() => setClipView(null)}
        />
      ) : null}
    </section>
  );
};

export default GroupChatRoom;
