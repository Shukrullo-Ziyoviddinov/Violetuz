import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useModalHardwareBack } from '../../useModalHardwareBack';
import './ChannelUnsubscribeConfirmModal.css';

export default function ChannelUnsubscribeConfirmModal({
  channelName = '',
  onClose,
  onConfirm,
}) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const lockRef = useRef(false);

  const { releaseHistory, abandonHistory } = useModalHardwareBack({
    historyKey: 'violetChannelUnsubscribeConfirm',
    isOpen: true,
    hasNested: busy,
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
    if (busy || lockRef.current) return;
    releaseHistory();
    onClose?.();
  };

  const confirmFromUi = async () => {
    if (busy || lockRef.current) return;
    lockRef.current = true;
    setBusy(true);
    try {
      abandonHistory();
      await Promise.resolve(onConfirm?.());
    } catch {
      lockRef.current = false;
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (busy || lockRef.current) return;
      releaseHistory();
      onClose?.();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [busy, onClose, releaseHistory]);

  const ru = (i18n.language || '').startsWith('ru');
  const cleanName = String(channelName || '').trim();
  const title = t('channel.delete', "O'chirish");
  const message = cleanName
    ? (ru
      ? `Вы действительно хотите удалить канал «${cleanName}»?`
      : `Chindan ham "${cleanName}" ushbu kanalni o'chirishni xohlaysizmi?`)
    : (ru
      ? 'Вы действительно хотите удалить этот канал?'
      : "Chindan ham ushbu kanalni o'chirishni xohlaysizmi?");

  return createPortal(
    <div
      className={`channel-unsubscribe-confirm${open ? ' is-open' : ''}`}
      role="presentation"
      onClick={closeFromUi}
    >
      <div
        className="channel-unsubscribe-confirm-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId}>{title}</h2>
        <p>{message}</p>
        <div className="channel-unsubscribe-confirm-actions">
          <button type="button" onClick={closeFromUi} disabled={busy}>
            {ru ? 'Нет' : "Yo'q"}
          </button>
          <button type="button" className="is-danger" onClick={confirmFromUi} disabled={busy}>
            {ru ? 'Да' : 'Ha'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
