import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import './GroupChatCenterAlert.css';

const GroupChatBlockConfirmModal = ({
  lang,
  name = '',
  busy = false,
  onClose,
  onConfirm,
}) => {
  const ru = lang === 'ru';
  const person = String(name || '').trim();
  const [open, setOpen] = useState(false);
  const [wait, setWait] = useState(false);
  const lockRef = useRef(false);
  const blocked = busy || wait;

  const { releaseHistory } = useModalHardwareBack({
    historyKey: 'violetGroupChatBlockConfirm',
    isOpen: true,
    hasNested: blocked,
    onNestedBack: () => {},
    onCloseFromHardware: () => {
      if (lockRef.current || busy) return;
      onClose?.();
    },
  });

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setOpen(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const closeFromUi = () => {
    if (blocked || lockRef.current) return;
    releaseHistory();
    onClose?.();
  };

  const confirmFromUi = async () => {
    if (blocked || lockRef.current) return;
    lockRef.current = true;
    setWait(true);
    try {
      await Promise.resolve(onConfirm?.());
      releaseHistory();
      onClose?.();
    } catch {
      lockRef.current = false;
      setWait(false);
    }
  };

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (busy || wait || lockRef.current) return;
      releaseHistory();
      onClose?.();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [busy, onClose, releaseHistory, wait]);

  const copy = ru
    ? (person
      ? `Вы действительно хотите заблокировать пользователя ${person}?`
      : 'Вы действительно хотите заблокировать этого пользователя?')
    : (person
      ? `Chindan ham ${person} foydalanuvchini bloklamoqchimisiz`
      : 'Chindan ham bu foydalanuvchini bloklamoqchimisiz');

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
        aria-labelledby="group-chat-block-confirm-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="group-chat-block-confirm-title">{ru ? 'Заблокировать?' : 'Bloklash?'}</h2>
        <p>{copy}</p>
        <div className="group-chat-center-alert-actions">
          <button type="button" onClick={closeFromUi} disabled={blocked}>
            {ru ? 'Нет' : 'Yo‘q'}
          </button>
          <button type="button" className="is-danger" onClick={confirmFromUi} disabled={blocked}>
            {ru ? 'Да' : 'Ha'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default GroupChatBlockConfirmModal;
