import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import ShareButton from '../../ShareButton/ShareButton';
import UserAvatar from '../../UserAvatar/UserAvatar';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import { normalizeUsername } from '../../../store/slices/userUtils';
import { shareGroupInviteToPeople } from '../Chat/chatHoldShare';
import './GroupChatAvatarPreview.css';

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const GroupChatAvatarPreview = ({
  group,
  lang,
  inviteUrl = '',
  sharePeople = [],
  onClose,
}) => {
  const ru = lang === 'ru';
  const name = String(group?.name || '').trim();
  const username = normalizeUsername(group?.username);
  const handle = username || name;
  const avatarSrc = String(group?.avatar || '').trim();
  const memberCount = Array.isArray(group?.members)
    ? group.members.length
    : Number(group?.memberCount) || 0;
  const shareSlug = group?.visibility === 'public'
    ? username
    : String(group?.secretToken || '').trim();

  const { releaseHistory } = useModalHardwareBack({
    historyKey: 'violetGroupChatAvatarPreview',
    isOpen: true,
    onCloseFromHardware: onClose,
  });

  const requestClose = () => {
    releaseHistory();
    onClose();
  };

  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.classList.add('group-chat-avatar-preview-open');
    document.body.style.overflow = 'hidden';

    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      if (document.querySelector('.share-modal-overlay')) return;
      requestCloseRef.current();
    };

    document.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('group-chat-avatar-preview-open');
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const bgStyle = avatarSrc
    ? { backgroundImage: `url(${avatarSrc})` }
    : undefined;

  return createPortal(
    <div
      className="group-chat-avatar-preview"
      role="dialog"
      aria-modal="true"
      aria-label={name || handle}
    >
      <div className="group-chat-avatar-preview-bg" style={bgStyle} />
      <div className="group-chat-avatar-preview-dim" />

      <header className="group-chat-avatar-preview-header">
        <button
          type="button"
          className="group-chat-avatar-preview-back"
          onClick={requestClose}
          aria-label={ru ? 'Назад' : 'Orqaga'}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none">
            <path
              d="M15 6l-6 6 6 6"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <span className="group-chat-avatar-preview-handle">{handle}</span>
        {inviteUrl ? (
          <ShareButton
            icon="send"
            dropdownInPortal
            className="group-chat-avatar-preview-share"
            movie={{ title: name }}
            absoluteUrl={inviteUrl}
            people={sharePeople}
            onSendPeople={(ids) => shareGroupInviteToPeople(
              { id: group?.id, slug: shareSlug, name, avatar: avatarSrc, memberCount },
              ids,
              group?.id
            )}
          />
        ) : (
          <span className="group-chat-avatar-preview-header-spacer" aria-hidden="true" />
        )}
      </header>

      <div className="group-chat-avatar-preview-stage">
        {name ? <div className="group-chat-avatar-preview-watermark">{name}</div> : null}
        <div className="group-chat-avatar-preview-circle">
          <UserAvatar
            src={avatarSrc}
            className="group-chat-avatar-preview-photo"
            alt=""
            fallback={<span>{initialsOf(name)}</span>}
          />
        </div>
      </div>
    </div>,
    document.body
  );
};

export default GroupChatAvatarPreview;
