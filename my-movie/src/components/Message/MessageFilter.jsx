import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import ScrollTouch from '../ScrollTouch/ScrollTouch';
import './MessageFilter.css';

export const MESSAGE_FILTERS = [
  { id: 'chats', uz: 'Chatlar', ru: 'Чаты' },
  { id: 'groups', uz: 'Guruhlar', ru: 'Группы' },
  { id: 'channels', uz: 'Kanallar', ru: 'Каналы' },
  { id: 'artists', uz: 'Artistlar', ru: 'Артисты' },
  { id: 'actors', uz: 'Aktyorlar', ru: 'Актёры' },
];

const lerp = (from, to, t) => from + (to - from) * t;

const MessageFilter = forwardRef(({ active: activeProp, onChange }, ref) => {
  const { i18n } = useTranslation();
  const lang = String(i18n.language || '').startsWith('ru') ? 'ru' : 'uz';
  const [innerActive, setInnerActive] = useState('chats');
  const [dragging, setDragging] = useState(false);
  const active = activeProp || innerActive;
  const activeRef = useRef(active);
  activeRef.current = active;
  const setActive = (id) => {
    if (!activeProp) setInnerActive(id);
    onChange?.(id);
  };
  const trackRef = useRef(null);
  const skipScrollRef = useRef(true);
  const draggingRef = useRef(false);
  const [pill, setPill] = useState({ x: 0, width: 0, ready: false });

  const placePill = useCallback((shift = 0, scrollSmooth = true) => {
    const track = trackRef.current;
    if (!track) return;
    const ids = MESSAGE_FILTERS.map((item) => item.id);
    const from = Math.max(0, ids.indexOf(activeRef.current));
    const dir = shift > 0 ? 1 : shift < 0 ? -1 : 0;
    const to = Math.max(0, Math.min(ids.length - 1, from + dir));
    const fromBtn = track.querySelector(`[data-filter="${ids[from]}"]`);
    const toBtn = track.querySelector(`[data-filter="${ids[to]}"]`);
    if (!fromBtn || !toBtn) return;
    const t = Math.min(1, Math.abs(Number(shift) || 0));
    const x = lerp(fromBtn.offsetLeft, toBtn.offsetLeft, t);
    const width = lerp(fromBtn.offsetWidth, toBtn.offsetWidth, t);
    setPill((current) => ({ x, width, ready: current.ready }));
    const pad = 6;
    const viewLeft = track.scrollLeft;
    const viewRight = viewLeft + track.clientWidth;
    const itemLeft = x - pad;
    const itemRight = x + width + pad;
    if (itemLeft < viewLeft || itemRight > viewRight) {
      const next = x - (track.clientWidth - width) / 2;
      track.scrollTo({
        left: Math.max(0, next),
        behavior: scrollSmooth && !skipScrollRef.current ? 'smooth' : 'auto',
      });
    }
  }, []);

  useImperativeHandle(ref, () => ({
    setDrag(shift, isDragging) {
      if (isDragging) {
        if (!draggingRef.current) {
          draggingRef.current = true;
          setDragging(true);
        }
        placePill(shift, false);
        return;
      }
      if (draggingRef.current) {
        draggingRef.current = false;
        setDragging(false);
      }
    },
  }), [placePill]);

  useLayoutEffect(() => {
    if (draggingRef.current) return;
    placePill(0, true);
    skipScrollRef.current = false;
  }, [active, dragging, lang, placePill]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return undefined;
    const frame = window.requestAnimationFrame(() => {
      setPill((current) => ({ ...current, ready: true }));
    });
    const measure = () => {
      if (draggingRef.current) return;
      placePill(0, false);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [placePill]);

  return (
    <ScrollTouch className="message-filter" ref={trackRef} role="tablist" aria-label={lang === 'ru' ? 'Фильтр' : 'Filter'}>
      <span
        className={`message-filter-pill${pill.ready ? ' is-ready' : ''}${dragging ? ' is-dragging' : ''}`}
        style={{ width: pill.width, transform: `translateX(${pill.x}px)` }}
        aria-hidden="true"
      />
      {MESSAGE_FILTERS.map((item) => {
        const selected = active === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            data-filter={item.id}
            aria-selected={selected}
            className={`message-filter-btn${selected ? ' is-active' : ''}`}
            onClick={() => setActive(item.id)}
          >
            {lang === 'ru' ? item.ru : item.uz}
          </button>
        );
      })}
    </ScrollTouch>
  );
});

MessageFilter.displayName = 'MessageFilter';

export default MessageFilter;
