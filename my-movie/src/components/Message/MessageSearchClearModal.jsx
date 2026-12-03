import React from 'react';
import { createPortal } from 'react-dom';
import { useModalHardwareBack } from '../../useModalHardwareBack';
import './MessageSearchClearModal.css';

const MessageSearchClearModal = ({ lang = 'uz', busy = false, onClose, onConfirm }) => {
  const ru = lang === 'ru';

  const { releaseHistory, abandonHistory } = useModalHardwareBack({
    historyKey: 'violetMessageSearchClear',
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
    <div
      className="message-search-clear-overlay"
      role="presentation"
      onClick={(event) => {
        event.stopPropagation();
        closeFromUi();
      }}
    >
      <div
        className="message-search-clear-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="message-search-clear-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="message-search-clear-title">
          {ru ? 'Очистить историю поиска' : 'Qidiruv tarixini tozalash'}
        </h2>
        <p>
          {ru
            ? 'Вы уверены, что хотите очистить всю историю поиска?'
            : 'Qidiruv tarixini barchasini tozalashga aminmisiz?'}
        </p>
        <div className="message-search-clear-actions">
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

export default MessageSearchClearModal;
