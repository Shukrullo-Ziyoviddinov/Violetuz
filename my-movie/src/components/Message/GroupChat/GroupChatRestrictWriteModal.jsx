import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { restrictGroupWrite } from '../../../api/groupsApi';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import GroupChatRadio from './GroupChatRadio';
import { writeDurationOf, writeUntilOf } from './groupChatPowers';
import './GroupChatRestrictWriteModal.css';

const MOBILE_QUERY = '(max-width: 768px)';
const DRAG_THRESHOLD = 8;
const CLOSE_MS = 320;

export const RESTRICT_WRITE_OPTIONS = [
  { id: '30m', uz: '30 daqiqa', ru: '30 минут' },
  { id: '1h', uz: '1 soat', ru: '1 час' },
  { id: '4h', uz: '4 soat', ru: '4 часа' },
  { id: '8h', uz: '8 soat', ru: '8 часов' },
  { id: '1d', uz: '1 kun', ru: '1 день' },
  { id: '1w', uz: '1 hafta', ru: '1 неделя' },
  { id: '1mo', uz: '1 oy', ru: '1 месяц' },
  { id: 'forever', uz: 'Hardoim', ru: 'Всегда' },
];

const CLEAR_OPTION = { id: 'clear', uz: 'Bekor qilish', ru: 'Отменить' };

const GroupChatRestrictWriteModal = ({
  lang,
  groupId = '',
  group,
  person,
  closing = false,
  onClose,
  onExited,
  onSaved,
}) => {
  const ru = lang === 'ru';
  const name = String(person?.name || '').trim() || (ru ? 'Участник' : 'A’zo');
  const banned = Boolean(writeUntilOf(person, group));
  const options = banned ? [...RESTRICT_WRITE_OPTIONS, CLEAR_OPTION] : RESTRICT_WRITE_OPTIONS;
  const [duration, setDuration] = useState(() => writeDurationOf(person, group) || '1h');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mobile, setMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches
  );
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragY, setDragY] = useState(0);
  const sheetRef = useRef(null);
  const dragRef = useRef(null);
  const skipClickRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const onExitedRef = useRef(onExited);
  const busyRef = useRef(false);
  onCloseRef.current = onClose;
  onExitedRef.current = onExited;
  busyRef.current = busy;

  const { releaseHistory } = useModalHardwareBack({
    historyKey: 'violetGroupChatRestrictWrite',
    isOpen: true,
    onCloseFromHardware: () => {
      if (busyRef.current) return;
      onCloseRef.current?.();
    },
  });

  const requestClose = useCallback(() => {
    if (busy) return;
    releaseHistory();
    onCloseRef.current?.();
  }, [busy, releaseHistory]);

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const apply = () => setMobile(media.matches);
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setSheetOpen(true));
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!closing) return undefined;
    setDragging(false);
    setDragY(0);
    const timer = window.setTimeout(() => onExitedRef.current?.(), CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape' || closing) return;
      event.stopImmediatePropagation();
      requestClose();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [closing, requestClose]);

  const onTouchMove = useCallback((event) => {
    const drag = dragRef.current;
    if (!drag || closing) return;
    const diff = event.touches[0].clientY - drag.y;
    if (diff <= DRAG_THRESHOLD) return;
    event.preventDefault();
    drag.moved = true;
    drag.current = diff;
    setDragging(true);
    setDragY(diff);
  }, [closing]);

  useEffect(() => {
    const node = sheetRef.current;
    if (!node || !mobile) return undefined;
    node.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => node.removeEventListener('touchmove', onTouchMove);
  }, [mobile, onTouchMove]);

  const onTouchStart = (event) => {
    if (!mobile || closing) return;
    dragRef.current = { y: event.touches[0].clientY, current: 0, moved: false };
  };

  const onTouchEnd = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || !mobile || closing) return;
    if (!drag.moved) {
      setDragging(false);
      setDragY(0);
      return;
    }
    skipClickRef.current = true;
    const height = sheetRef.current?.offsetHeight || 320;
    if (drag.current > height * 0.35) {
      requestClose();
      return;
    }
    setDragging(false);
    setDragY(0);
  };

  const pick = (id) => {
    if (skipClickRef.current) {
      skipClickRef.current = false;
      return;
    }
    setDuration(id);
  };

  const opened = sheetOpen && !closing;
  const overlayClass = [
    'group-chat-restrict-overlay',
    opened ? 'is-open' : '',
    closing ? 'is-closing' : '',
    mobile ? '' : 'is-desktop',
  ].filter(Boolean).join(' ');
  const sheetClass = [
    'group-chat-restrict-sheet',
    mobile ? 'is-mobile' : 'is-desktop',
    opened ? 'is-open' : '',
    dragging ? 'is-dragging' : '',
    closing ? 'is-closing' : '',
  ].filter(Boolean).join(' ');

  return createPortal(
    <div
      className={overlayClass}
      onClick={(event) => {
        if (event.target === event.currentTarget && !closing) requestClose();
      }}
    >
      <section
        ref={sheetRef}
        className={sheetClass}
        role="dialog"
        aria-modal="true"
        aria-labelledby="group-chat-restrict-title"
        onClick={(event) => event.stopPropagation()}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        style={mobile && dragging && dragY > 0 ? { transform: `translateY(${dragY}px)` } : undefined}
      >
        {mobile ? (
          <div className="group-chat-restrict-handle" aria-hidden="true" />
        ) : (
          <button
            type="button"
            className="group-chat-restrict-close"
            onClick={requestClose}
            aria-label={ru ? 'Закрыть' : 'Yopish'}
          >
            ×
          </button>
        )}
        <h2 id="group-chat-restrict-title" className="group-chat-restrict-title">
          {ru ? 'Запретить писать' : 'Yozishni cheklash'}
        </h2>
        <p className="group-chat-restrict-lead">
          {ru
            ? `${name} не сможет писать в группу`
            : `${name} guruhga yozolmaydi`}
        </p>
        <div className="group-chat-restrict-options" role="radiogroup" aria-label={ru ? 'Срок' : 'Muddat'}>
          {options.map((item) => {
            const on = duration === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={on}
                className={`group-chat-restrict-option${item.id === 'clear' ? ' is-clear' : ''}`}
                disabled={busy}
                onClick={() => pick(item.id)}
              >
                <span>{ru ? item.ru : item.uz}</span>
                <GroupChatRadio on={on} />
              </button>
            );
          })}
        </div>
        {error ? <p className="group-chat-restrict-error">{error}</p> : null}
        <button
          type="button"
          className="group-chat-restrict-save"
          disabled={busy}
          onClick={async () => {
            if (busy || closing) return;
            const id = String(person?.id || '').trim();
            if (!id || !groupId) return;
            setBusy(true);
            setError('');
            try {
              const row = await restrictGroupWrite(groupId, { userId: id, duration });
              onSaved?.(row);
              releaseHistory();
              onCloseRef.current?.();
            } catch (err) {
              setError(String(err?.message || (ru ? 'Не удалось сохранить' : 'Saqlab bo‘lmadi')));
              setBusy(false);
            }
          }}
        >
          {ru ? 'Сохранить' : 'Saqlash'}
        </button>
      </section>
    </div>,
    document.body
  );
};

export default GroupChatRestrictWriteModal;
