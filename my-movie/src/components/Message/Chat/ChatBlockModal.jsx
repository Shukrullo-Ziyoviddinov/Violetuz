import React from 'react';
import { createPortal } from 'react-dom';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import './ChatBlockModal.css';

const ChatBlockModal = ({ lang = 'uz', name = '', busy = false, onClose, onConfirm }) => {
  const ru = lang === 'ru';
  const person = String(name || '').trim() || (ru ? 'пользователя' : 'foydalanuvchini');

  const { releaseHistory, abandonHistory } = useModalHardwareBack({
    historyKey: 'violetChatBlock',
    isOpen: true,
    onCloseFromHardware: onClose,
  });

  const closeFromUi = () => {
    if (busy) return;
    releaseHistory();
    onClose?.();
  };

  const confirmFromUi = () => {
    if (busy) return;
    abandonHistory();
    onConfirm?.();
  };

  return createPortal(
    <div className="chat-block-modal" role="presentation" onClick={closeFromUi}>
      <div
        className="chat-block-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="chat-block-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="chat-block-title">{ru ? 'Заблокировать?' : 'Bloklash?'}</h2>
        <p>
          {ru
            ? `Вы уверены, что хотите заблокировать ${person}?`
            : `Chindan ham ${person} ni bloklashga aminmisiz?`}
        </p>
        <ul className="chat-block-facts">
          <li>
            <i className="fa-solid fa-comment-slash" aria-hidden="true" />
            <span>{ru ? 'Написание сообщений' : 'Xabar yozish'}</span>
          </li>
          <li>
            <i className="fa-solid fa-bell-slash" aria-hidden="true" />
            <span>{ru ? 'Уведомления не будут приходить' : 'Bildirishnomalar kelmaydi'}</span>
          </li>
        </ul>
        <div className="chat-block-actions">
          <button type="button" onClick={closeFromUi} disabled={busy}>
            {ru ? 'Нет' : 'Yo‘q'}
          </button>
          <button type="button" className="is-danger" onClick={confirmFromUi} disabled={busy}>
            {ru ? 'Да' : 'Ha'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ChatBlockModal;
