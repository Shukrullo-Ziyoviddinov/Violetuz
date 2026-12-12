import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import './GroupChatCenterAlert.css';

const GroupChatDeleteGroupModal = ({
  lang,
  busy = false,
  onClose,
  onConfirm,
}) => {
  const ru = lang === 'ru';
  const [open, setOpen] = useState(false);
  const [wait, setWait] = useState(false);
  const lockRef = useRef(false);
  const blocked = busy || wait;

  const { releaseHistory } = useModalHardwareBack({
    historyKey: 'violetGroupChatDeleteConfirm',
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
        aria-labelledby="group-chat-delete-confirm-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="group-chat-delete-confirm-title">{ru ? 'Удалить?' : 'O‘chirish?'}</h2>
        <p>
          {ru
            ? 'Вы действительно хотите удалить эту группу?'
            : 'Ushbu guruhni chindan ham o‘chermoqchimisiz'}
        </p>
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

export default GroupChatDeleteGroupModal;
