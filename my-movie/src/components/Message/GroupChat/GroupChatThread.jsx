import React from 'react';
import UserAvatar from '../../UserAvatar/UserAvatar';
import ChatMessageBlock from '../Chat/ChatMessageBlock';
import ChatReplySwipe from '../Chat/ChatReplySwipe';
import GroupChatReactionChips from './GroupChatReactionChips';
import { beginChatHoldPress } from '../Chat/chatHoldPress';
import useChatReactionPop from '../Chat/useChatReactionPop';
import { clipCards } from '../Chat/ChatClipFan';
import { sharePosterOf, quoteVideoOf, isShareQuote } from '../Chat/chatPinDraft';
import { groupVoiceFetchUrl } from '../../../api/groupsApi';
import './GroupChatThread.css';

const clipShots = (item) => {
  const cards = clipCards(item?.clips);
  const local = Array.isArray(item?.clipLocal) ? item.clipLocal : [];
  return cards.map((clip, index) => ({
    ...clip,
    url: String(local[index] || '').trim() || clip.url,
  }));
};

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

const readIcon = (
  <svg width="16" height="12" viewBox="0 0 28 14" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
    <path d="M1.5 7.5 5.2 11.2 12.5 3" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M9 7.5 12.7 11.2 20 3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const pinMark = (
  <svg className="chat-send-pin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
    <path d="M9 4.2h6l-.8 5.2 2.6 2.4H7.2L9.8 9.4 9 4.2Z" strokeLinejoin="round" />
    <path d="M12 11.8V20" strokeLinecap="round" />
  </svg>
);

const formatClock = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

const sendCopy = (lang) => (lang === 'ru'
  ? { sending: 'Отправляется', failed: 'Не отправлено', retry: 'Повторить', delivered: 'Доставлено', read: 'Прочитано' }
  : { sending: 'Yuborilmoqda', failed: 'Yuborilmadi', retry: 'Qayta urinish', delivered: 'Yetkazildi', read: 'O‘qildi' });

const replyLabel = (item, mine, selfId, lang) => {
  const quoteMine = sameId(item.replyTo?.senderId, selfId);
  if (lang === 'ru') {
    if (mine && quoteMine) return 'Ответ себе';
    if (mine) return 'Ваш ответ';
    if (quoteMine) return 'Вам ответили';
    return 'Ответ';
  }
  if (mine && quoteMine) return 'O‘zingizga javob';
  if (mine) return 'Sizning javobingiz';
  if (quoteMine) return 'Sizga javob berdi';
  return 'Javob';
};

const GroupSendStatus = ({ item, lang, membersById, onRetry, pinned = false }) => {
  const copy = sendCopy(lang);
  const mark = pinned ? pinMark : null;
  if (item.status === 'sending') {
    return (
      <p className="chat-send-status">
        {mark}
        <span>{Number.isFinite(Number(item.progress)) && Number(item.progress) > 0 ? `${copy.sending} ${Math.round(item.progress)}%` : copy.sending}</span>
        {clockIcon}
      </p>
    );
  }
  if (item.status === 'failed') {
    return (
      <button
        type="button"
        className="chat-send-status is-failed"
        title={item.sendError}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => onRetry?.(item.id)}
      >
        {mark}
        <span>{`${copy.failed} · ${copy.retry}`}</span>
        {alertIcon}
      </button>
    );
  }
  const clock = formatClock(item.createdAt);
  const readers = (Array.isArray(item.reads) ? item.reads : [])
    .filter((entry) => entry?.userId)
    .sort((left, right) => new Date(left.at || 0) - new Date(right.at || 0))
    .slice(0, 2)
    .map((entry) => {
      const person = membersById.get(String(entry.userId || '').toLowerCase()) || {};
      return {
        id: entry.userId,
        name: person.name || entry.name || '',
        avatar: person.avatar || entry.avatar || '',
      };
    });
  if (readers.length) {
    return (
      <p className="chat-send-status is-read">
        {mark}
        {readIcon}
        <span>{clock ? `${clock} · ${copy.read}` : copy.read}</span>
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
      {mark}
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
  heldId = '',
  onHold,
  onReply,
  onToggleReaction,
  onOpenReactions,
  onOpenVideo,
  onDownloadVideo,
  onOpenPhoto,
  onOpenLinkImage,
  onOpenClip,
  onCancelUpload,
  onRetry,
  onOpenSender,
}) => {
  const byId = new Map(
    (Array.isArray(members) ? members : []).map((person) => [String(person.id || '').toLowerCase(), person])
  );
  (Array.isArray(messages) ? messages : []).forEach((row) => {
    const id = String(row?.senderId || '').trim().toLowerCase();
    if (!id || byId.has(id)) return;
    if (!row.senderName && !row.senderAvatar) return;
    byId.set(id, { id, name: row.senderName || '', avatar: row.senderAvatar || '' });
  });
  const pop = useChatReactionPop(messages);

  return (
    <div className="group-chat-list">
      {messages.map((item) => {
        const mine = sameId(item.senderId, selfId);
        const sender = byId.get(String(item.senderId || '').toLowerCase()) || {
          id: item.senderId,
          name: item.senderName || '',
          avatar: item.senderAvatar || '',
        };
        const video = item.video;
        const text = String(item?.text || '').trim();
        const quote = String(item.replyTo?.text || '').trim();
        const hasBubble = Boolean(
          item.voice?.duration
          || video?.url
          || item.photos?.length
          || item.photoLocal?.length
          || item.clips?.length
          || item.sticker
          || item.gif
          || item.animationId
          || item.animated
          || item.groupShare?.slug
          || item.contentShare?.kind
          || text
        );
        if (!hasBubble) return null;
        const clock = formatClock(item.createdAt);
        const pinned = item.pinned === true;
        const status = item.video?.url && (item.uploading || item.failed)
          ? null
          : (mine
            ? <GroupSendStatus item={item} lang={lang} membersById={byId} onRetry={onRetry} pinned={pinned} />
            : (clock || pinned ? <p className="chat-send-status is-in">{pinned ? pinMark : null}{clock}</p> : null));
        const quoted = messages.find((row) => sameId(row.id, item.replyTo?.id));
        return (
          <article
            key={item.id}
            className={`group-msg${mine ? ' is-mine' : ''}${heldId && heldId === item.id ? ' is-held' : ''}`}
            data-message-id={item.id}
            onContextMenu={(event) => event.preventDefault()}
            onPointerDown={(event) => beginChatHoldPress(event, { item, mine, quote, onHold })}
          >
            <div className="group-msg-row">
            {mine ? null : (
              <button
                type="button"
                className="group-msg-avatar"
                aria-label={sender.name || ''}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  const id = String(item.senderId || sender.id || '').trim();
                  if (!id) return;
                  onOpenSender?.(id);
                }}
              >
                <UserAvatar
                  src={sender.avatar}
                  className="group-msg-avatar-img"
                  fallback={<span className="group-msg-avatar-fallback">{initialsOf(sender.name)}</span>}
                />
              </button>
            )}
            <div className="group-msg-body">
              {quote ? <p className="chat-reply-label">{replyLabel(item, mine, selfId, lang)}</p> : null}
              <ChatReplySwipe
                mine={mine}
                onReply={() => {
                  if (String(item.id || '').startsWith('local-')) return false;
                  onReply?.(item);
                  return true;
                }}
              >
                <ChatMessageBlock
                  text={item.text}
                  mine={mine}
                  held={heldId === item.id}
                  quote={quote}
                  replyId={item.replyTo?.id || ''}
                  animated={item.animated === true}
                  animationId={item.animationId || ''}
                  gif={item.gif || ''}
                  sticker={item.sticker || ''}
                  photos={item.photos}
                  clips={clipShots(item)}
                  localPhotos={item.photoLocal}
                  onOpenPhoto={(index, origin) => onOpenPhoto?.(item, index, origin)}
                  onOpenClip={(index, origin) => onOpenClip?.(item, index, origin)}
                  link={item.link}
                  groupShare={item.groupShare}
                  contentShare={item.contentShare}
                  onOpenLinkImage={(url, origin) => onOpenLinkImage?.(url, origin)}
                  photoCaching={item.photoCaching === true}
                  video={video?.url ? {
                    ...video,
                    still: video.still || video.poster || '',
                  } : null}
                  voice={item.voice?.duration ? item.voice : null}
                  voiceId={item.voiceMessageId || item.id}
                  fetchUrl={groupId && item.id && !String(item.id).startsWith('local-')
                    ? groupVoiceFetchUrl(groupId, item.id)
                    : ''}
                  senderName={sender.name}
                  lang={lang}
                  uploading={item.uploading === true}
                  failed={item.failed === true}
                  progress={item.progress || 0}
                  downloadProgress={item.downloadProgress}
                  onCancelUpload={item.uploading || item.failed ? () => onCancelUpload?.(item.id) : undefined}
                  onDownload={!item.uploading && !item.failed ? () => onDownloadVideo?.(item) : undefined}
                  onOpen={!item.uploading && !item.failed ? () => onOpenVideo?.(item) : undefined}
                  quoteAnimated={item.replyTo?.animated === true}
                  quoteAnimationId={item.replyTo?.animationId || ''}
                  quoteGif={item.replyTo?.gif || ''}
                  quoteSticker={item.replyTo?.sticker || ''}
                  quoteVideo={quoteVideoOf(quoted, item.replyTo)}
                  quotePhotos={(() => {
                    if (sharePosterOf(quoted?.contentShare) || isShareQuote(quoted?.contentShare)) return [];
                    const list = quoted?.photoLocal?.length ? quoted.photoLocal : quoted?.photos;
                    const shots = (Array.isArray(list) ? list : []).map((url) => String(url || '').trim()).filter(Boolean);
                    if (shots.length) return shots;
                    const one = String(item.replyTo?.photo || '').trim();
                    return one ? [one] : [];
                  })()}
                  quoteClips={
                    sharePosterOf(quoted?.contentShare) || isShareQuote(quoted?.contentShare)
                      ? []
                      : clipCards(quoted?.clips || item.replyTo?.clips)
                  }
                  status={status}
                />
              </ChatReplySwipe>
            </div>
            </div>
            <GroupChatReactionChips
              reactions={item.reactions}
              messageId={item.id}
              selfId={selfId}
              lang={lang}
              pop={pop}
              onToggle={(emoji) => onToggleReaction?.(item, emoji)}
              onMore={() => onOpenReactions?.(item)}
            />
          </article>
        );
      })}
    </div>
  );
};

export default GroupChatThread;
