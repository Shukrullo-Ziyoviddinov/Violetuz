import React from 'react';
import UserAvatar from '../../UserAvatar/UserAvatar';
import VoiceMessageCard from '../Chat/Microphone/VoiceMessageCard';
import ChatVideoNote from '../Chat/ChatVideoNote';
import ChatPhotoFan from '../Chat/ChatPhotoFan';
import ChatClipFan, { clipCards } from '../Chat/ChatClipFan';
import ChatMessageBlock from '../Chat/ChatMessageBlock';
import { groupVoiceFetchUrl } from '../../../api/groupsApi';
import './GroupChatThread.css';

const sameId = (left, right) =>
  String(left || '').trim().toLowerCase() === String(right || '').trim().toLowerCase();

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts[0].slice(0, 1).toUpperCase();
};

const clockIcon = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const alertIcon = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 8v5" strokeLinecap="round" />
    <circle cx="12" cy="16.2" r="0.9" fill="currentColor" stroke="none" />
  </svg>
);

const checkIcon = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
    <path d="M5 12.5 9.2 17 19 7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const formatClock = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

const sendCopy = (lang) => (lang === 'ru'
  ? { sending: 'Отправляется', failed: 'Не отправлено', delivered: 'Доставлено' }
  : { sending: 'Yuborilmoqda', failed: 'Yuborilmadi', delivered: 'Yetkazildi' });

const photoShots = (item) => {
  const remote = (Array.isArray(item?.photos) ? item.photos : [])
    .map((url) => String(url || '').trim())
    .filter(Boolean);
  const local = Array.isArray(item?.photoLocal) ? item.photoLocal : [];
  if (!remote.length) return local.map((url) => String(url || '').trim()).filter(Boolean);
  return remote.map((url, index) => String(local[index] || '').trim() || url);
};

const clipShots = (item) => {
  const cards = clipCards(item?.clips);
  const local = Array.isArray(item?.clipLocal) ? item.clipLocal : [];
  return cards.map((clip, index) => ({
    ...clip,
    url: String(local[index] || '').trim() || clip.url,
  }));
};

const GroupSendStatus = ({ item, lang, membersById }) => {
  const copy = sendCopy(lang);
  if (item.status === 'sending') {
    return (
      <p className="chat-send-status">
        <span>{Number.isFinite(Number(item.progress)) && Number(item.progress) > 0 ? `${copy.sending} ${Math.round(item.progress)}%` : copy.sending}</span>
        {clockIcon}
      </p>
    );
  }
  if (item.status === 'failed') {
    return (
      <p className="chat-send-status is-failed">
        <span>{copy.failed}</span>
        {alertIcon}
      </p>
    );
  }
  const clock = formatClock(item.createdAt);
  const readers = (Array.isArray(item.reads) ? item.reads : [])
    .filter((entry) => entry?.userId)
    .sort((left, right) => new Date(left.at || 0) - new Date(right.at || 0))
    .slice(0, 2)
    .map((entry) => membersById.get(String(entry.userId || '').toLowerCase()) || { id: entry.userId, name: '', avatar: '' });
  if (readers.length) {
    return (
      <p className="chat-send-status is-read">
        {clock ? <span>{clock}</span> : null}
        <span className="chat-send-avatars">
          {readers.map((person, index) => (
            <span
              key={person.id || index}
              className={`chat-send-avatar${readers.length > 1 && index === 0 ? ' is-back' : ''}${readers.length > 1 && index === 1 ? ' is-front' : ''}`}
            >
              <UserAvatar
                src={person.avatar}
                className="chat-send-avatar-img"
                alt=""
                fallback={<span>{initialsOf(person.name)}</span>}
              />
            </span>
          ))}
        </span>
      </p>
    );
  }
  return (
    <p className="chat-send-status">
      <span>{clock ? `${clock} · ${copy.delivered}` : copy.delivered}</span>
      {checkIcon}
    </p>
  );
};

const GroupChatThread = ({
  messages = [],
  members = [],
  selfId = '',
  groupId = '',
  lang = 'uz',
  onOpenVideo,
  onDownloadVideo,
  onOpenPhoto,
  onOpenClip,
  onCancelUpload,
}) => {
  const byId = new Map(
    (Array.isArray(members) ? members : []).map((person) => [String(person.id || '').toLowerCase(), person])
  );

  return (
    <div className="group-chat-list">
      {messages.map((item) => {
        const mine = sameId(item.senderId, selfId);
        const sender = byId.get(String(item.senderId || '').toLowerCase()) || {};
        const voice = item.voice;
        const video = item.video;
        const photos = photoShots(item);
        const clips = clipShots(item);
        const text = String(item?.text || '').trim();
        const hasBubble = Boolean(
          voice?.duration
          || video?.url
          || photos.length
          || clips.length
          || item.sticker
          || item.gif
          || item.animationId
          || item.animated
          || text
        );
        if (!hasBubble) return null;
        const failed = item.status === 'failed';
        const status = mine ? <GroupSendStatus item={item} lang={lang} membersById={byId} /> : null;
        return (
          <article key={item.id} className={`group-msg${mine ? ' is-mine' : ''}`} data-message-id={item.id}>
            {mine ? null : (
              <span className="group-msg-avatar" aria-hidden="true">
                <UserAvatar
                  src={sender.avatar}
                  className="group-msg-avatar-img"
                  fallback={<span className="group-msg-avatar-fallback">{initialsOf(sender.name)}</span>}
                />
              </span>
            )}
            {clips.length ? (
              <div className="group-msg-block is-clips">
                <ChatClipFan clips={clips} onOpen={(index, origin) => onOpenClip?.(item, index, origin)} />
                {status}
              </div>
            ) : photos.length ? (
              <div className="group-msg-block is-photos">
                <ChatPhotoFan photos={photos} onOpen={(index, origin) => onOpenPhoto?.(item, index, origin)} />
                {status}
              </div>
            ) : video?.url ? (
              <div className="group-msg-block is-video">
                <ChatVideoNote
                  url={video.playback || (String(video.url || '').startsWith('blob:') ? video.url : '')}
                  poster={video.playback || String(video.url || '').startsWith('blob:') ? '' : (video.still || video.poster || '')}
                  preview={!video.playback && !String(video.url || '').startsWith('blob:') && !video.still && !video.poster ? video.url : ''}
                  duration={video.duration}
                  start={video.start}
                  uploading={item.uploading === true}
                  failed={item.failed === true}
                  progress={item.progress || 0}
                  fetching={!video.playback && !String(video.url || '').startsWith('blob:')}
                  downloadProgress={item.downloadProgress}
                  onCancel={item.uploading || item.failed ? () => onCancelUpload?.(item.id) : undefined}
                  onDownload={!item.uploading && !item.failed ? () => onDownloadVideo?.(item) : undefined}
                  onOpen={!item.uploading && !item.failed ? () => onOpenVideo?.(item) : undefined}
                />
                {item.uploading || item.failed ? null : status}
              </div>
            ) : voice?.duration ? (
              <div className="group-msg-block is-voice">
                <VoiceMessageCard
                  id={item.voiceMessageId || item.id}
                  duration={voice.duration}
                  url={voice.url}
                  blob={voice.blob}
                  mine={mine}
                  status={failed ? (lang === 'ru' ? 'Ошибка' : 'Xato') : item.status === 'sending' ? '…' : ''}
                  senderName={sender.name}
                  lang={lang}
                  fetchUrl={groupId && item.id && !String(item.id).startsWith('local-')
                    ? groupVoiceFetchUrl(groupId, item.id)
                    : ''}
                />
                {item.status === 'sending' || failed ? null : status}
              </div>
            ) : (
              <ChatMessageBlock
                text={item.text}
                mine={mine}
                animated={item.animated === true}
                animationId={item.animationId || ''}
                gif={item.gif || ''}
                sticker={item.sticker || ''}
                status={status}
              />
            )}
          </article>
        );
      })}
    </div>
  );
};

export default GroupChatThread;
