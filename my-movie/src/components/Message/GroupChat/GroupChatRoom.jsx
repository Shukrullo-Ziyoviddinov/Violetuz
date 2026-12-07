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
} from '../Chat/chatVideoFile';
import { bubbleVars, readBubbleChoice } from '../Chat/chatBubbles';
import { readWallpaper } from '../Chat/chatWallpaper';
import ChatComposer from '../Chat/ChatComposer';
import ChatVideoRecorder from '../Chat/ChatVideoRecorder';
import ChatVideoPlayer from '../Chat/ChatVideoPlayer';
import GroupChatHeader from './GroupChatHeader';
import GroupChatThread from './GroupChatThread';
import '../Chat/Chat.css';
import './GroupChatRoom.css';

const HEADER_FALLBACK = { r: 20, g: 16, b: 31 };
const HEADER_ALPHA = 0.8;
const HEADER_PILL_ALPHA = 0.92;
const HEADER_SHADOW_ALPHA = 0.35;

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
  const voiceUploadsRef = useRef(new Map());
  const videoUploadsRef = useRef(new Map());
  const videoHydrateRef = useRef(new Set());
  const videoFetchesRef = useRef(new Set());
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
            if (!row.video?.url) return row;
            const playback = previous?.video?.playback;
            const still = previous?.video?.still;
            return {
              ...row,
              ...(previous?.downloadProgress != null ? { downloadProgress: previous.downloadProgress } : {}),
              video: {
                ...row.video,
                ...(playback ? { playback } : {}),
                ...(still ? { still } : {}),
              },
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

  useEffect(() => {
    messages.forEach((item) => {
      if (item.video?.url && !item.video.playback && !String(item.video.url).startsWith('blob:')) {
        void attachSavedVideo(item.id);
      }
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

  const notice = !authReady || !ready
    ? ''
    : !isLoggedIn
      ? (lang === 'ru' ? 'Войдите, чтобы открыть группу' : 'Guruhni ochish uchun hisobingizga kiring')
      : failed || !group
        ? (lang === 'ru' ? 'Группа не открылась' : 'Guruh ochilmadi')
        : '';

  const canCompose = Boolean(ready && isLoggedIn && group && !failed);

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
    </section>
  );
};

export default GroupChatRoom;
