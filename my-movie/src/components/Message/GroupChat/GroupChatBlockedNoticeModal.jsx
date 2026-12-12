import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import './GroupChatCenterAlert.css';

const GroupChatBlockedNoticeModal = ({ lang, onClose }) => {
  const ru = lang === 'ru';
  const [open, setOpen] = useState(false);

  const { releaseHistory } = useModalHardwareBack({
    historyKey: 'violetGroupChatBlockedNotice',
    isOpen: true,
    onCloseFromHardware: () => onClose?.(),
  });

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setOpen(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const closeFromUi = () => {
    releaseHistory();
    onClose?.();
  };

  return createPortal(
    <div
      className={`group-chat-center-alert${open ? ' is-open' : ''}`}
      role="presentation"
      onClick={closeFromUi}
    >
      <div
        className="group-chat-center-alert-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="group-chat-blocked-notice-title"
        onClick={(event) => event.stopPropagation()}
      >
        <p id="group-chat-blocked-notice-title">
          {ru
            ? 'Вы не можете посетить эту группу, потому что вас заблокировали.'
            : 'Ushbu guruhda siz bloklanganligingiz sababli tashrif buyura olmaysiz'}
        </p>
        <button type="button" className="group-chat-center-alert-hop" onClick={closeFromUi}>
          {ru ? 'Хорошо' : 'Hop'}
        </button>
      </div>
    </div>,
    document.body
  );
};

export default GroupChatBlockedNoticeModal;
