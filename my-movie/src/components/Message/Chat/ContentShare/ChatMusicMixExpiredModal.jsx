import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalHardwareBack } from '../../../../useModalHardwareBack';
import './ChatMusicMixExpiredModal.css';

const ChatMusicMixExpiredModal = ({ open = false, lang = 'uz', onClose }) => {
  const ru = lang === 'ru';
  const [entered, setEntered] = useState(false);

  const { releaseHistory } = useModalHardwareBack({
    historyKey: 'violetChatMusicMixExpired',
    isOpen: Boolean(open),
    onCloseFromHardware: () => onClose?.(),
  });

  useEffect(() => {
    if (!open) {
      setEntered(false);
      return undefined;
    }
    const id = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  if (!open) return null;

  const closeFromUi = () => {
    releaseHistory();
    onClose?.();
  };

  return createPortal(
    <div
      className={`chat-music-mix-expired${entered ? ' is-open' : ''}`}
      role="presentation"
      onClick={closeFromUi}
    >
      <div
        className="chat-music-mix-expired-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="chat-music-mix-expired-title"
        onClick={(event) => event.stopPropagation()}
      >
        <p id="chat-music-mix-expired-title">
          {ru ? 'Этот микс устарел или удалён' : 'Bu mix eskirgan yoki o‘chirilgan'}
        </p>
        <button type="button" className="chat-music-mix-expired-hop" onClick={closeFromUi}>
          {ru ? 'Хорошо' : 'Hop'}
        </button>
      </div>
    </div>,
    document.body
  );
};

export default ChatMusicMixExpiredModal;
