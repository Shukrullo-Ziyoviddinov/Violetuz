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

const sendHint = (item, lang) => {
  if (item.status !== 'sending' && item.status !== 'failed') return null;
  const failed = item.status === 'failed';
  return (
    <p className={`group-msg-send${failed ? ' is-failed' : ''}`}>
      {failed
        ? (lang === 'ru' ? 'Не отправлено' : 'Yuborilmadi')
        : (lang === 'ru' ? 'Отправляется' : 'Yuborilmoqda')}
      {item.status === 'sending' && Number(item.progress) > 0 ? ` ${Math.round(item.progress)}%` : ''}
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
    (Array.isArray(members) ? members : []).map((person) => [String(person.id || ''), person])
  );

  return (
    <div className="group-chat-list">
      {messages.map((item) => {
        const mine = sameId(item.senderId, selfId);
        const sender = byId.get(String(item.senderId || '')) || {};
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
        const hint = sendHint(item, lang);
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
                {hint}
              </div>
            ) : photos.length ? (
              <div className="group-msg-block is-photos">
                <ChatPhotoFan photos={photos} onOpen={(index, origin) => onOpenPhoto?.(item, index, origin)} />
                {hint}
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
              </div>
            ) : (
              <ChatMessageBlock
                text={item.text}
                mine={mine}
                animated={item.animated === true}
                animationId={item.animationId || ''}
                gif={item.gif || ''}
                sticker={item.sticker || ''}
                status={hint}
              />
            )}
          </article>
        );
      })}
    </div>
  );
};

export default GroupChatThread;
