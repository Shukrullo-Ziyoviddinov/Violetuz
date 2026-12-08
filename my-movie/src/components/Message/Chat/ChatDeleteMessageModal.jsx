import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import './ChatDeleteMessageModal.css';

const ChatDeleteMessageModal = ({
  peerName,
  lang,
  busy,
  front = false,
  title,
  question,
  hideCheck = false,
  cancelLabel,
  onClose,
  onConfirm,
}) => {
  const ru = lang === 'ru';
  const [forPeer, setForPeer] = useState(false);
  const name = String(peerName || '').trim() || (ru ? 'собеседника' : 'suhbatdosh');
  const heading = title || (ru ? 'Удалить сообщение' : 'Xabarni o‘chirish');
  const body = question || (ru ? 'Вы действительно хотите удалить сообщение?' : 'Haqiqatdan ham xabarni o‘chermoqchimisiz?');
  const cancel = cancelLabel || (ru ? 'Отмена' : 'Bekor qilish');

  return createPortal(
      <div className={`chat-delete-modal${front ? ' is-front' : ''}`} role="presentation" onClick={onClose}>
      <div
        className="chat-delete-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="chat-delete-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="chat-delete-title">{heading}</h2>
        <p>{body}</p>
        {hideCheck ? null : (
          <label className="chat-delete-check">
            <input
              type="checkbox"
              checked={forPeer}
              onChange={(event) => setForPeer(event.target.checked)}
            />
            <span>
              {ru ? 'Удалить и для ' : null}
              <strong className="chat-delete-name">{name}</strong>
              {ru ? null : ' uchun ham o‘chirilsin'}
            </span>
          </label>
        )}
        <div className={`chat-delete-actions${hideCheck ? ' is-plain' : ''}`}>
          <button type="button" onClick={onClose} disabled={busy}>{cancel}</button>
          <button type="button" className="is-danger" onClick={() => onConfirm(hideCheck ? false : forPeer)} disabled={busy}>
            {ru ? 'Удалить' : 'O‘chirish'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ChatDeleteMessageModal;
