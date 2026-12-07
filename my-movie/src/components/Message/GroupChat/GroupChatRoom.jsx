import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../context/AuthContext';
import {
  fetchGroup,
  fetchGroupMessages,
  sendGroupMessageRequest,
  sendGroupVoiceRequest,
} from '../../../api/groupsApi';
import { saveChatVoiceFile } from '../Chat/chatVideoFile';
import { bubbleVars, readBubbleChoice } from '../Chat/chatBubbles';
import { readWallpaper } from '../Chat/chatWallpaper';
import ChatComposer from '../Chat/ChatComposer';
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
  const voiceUploadsRef = useRef(new Map());

  const selfId = profile?.id || '';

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
        setMessages(rows);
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
        />
      ) : null}
    </section>
  );
};

export default GroupChatRoom;
