import React, { useEffect, useRef } from 'react';
import './ChatHeaderMenu.css';

const Icon = ({ children }) => (
  <svg className="chat-header-menu-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

const ICONS = {
  user: (
    <>
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5.2 19.2c1.3-3.1 3.6-4.6 6.8-4.6s5.5 1.5 6.8 4.6" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="m16 16 4 4" />
    </>
  ),
  film: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="m3 7 3.2-4h3.4L7.2 7M10 7l3.2-4h3.4L14.2 7M16.6 7 19.8 3H21" />
    </>
  ),
  image: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <circle cx="8.5" cy="10" r="1.3" />
      <path d="m3.5 16 4.6-4 3.2 3 2.2-2 6 5" />
    </>
  ),
  bell: (
    <>
      <path d="M6 16V11a6 6 0 1 1 12 0v5l1.4 2H4.6L6 16Z" />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </>
  ),
  wallpaper: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <circle cx="15.2" cy="9.2" r="1.3" />
      <path d="m3.5 15.5 5-4.2 3 2.5 2.2-1.8 6.8 5" />
    </>
  ),
  flag: (
    <>
      <path d="M6 3.5v17" />
      <path d="M6 5h11.2L15 8.2 17.2 11.5H6" />
    </>
  ),
  ban: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="m7.2 7.2 9.6 9.6" />
    </>
  ),
  trash: (
    <>
      <path d="M4.5 7h15" />
      <path d="M9 7V5.2h6V7" />
      <path d="m7 7 .8 12h8.4L17 7" />
      <path d="M10 11v5M14 11v5" />
    </>
  ),
};

const menuRows = (ru, filmCount) => {
  const count = Number(filmCount) || 0;
  return [
    { id: 'profile', label: ru ? 'Посмотреть профиль' : 'Profilni ko‘rish', icon: 'user' },
    { id: 'search', label: ru ? 'Поиск в чате' : 'Chatda qidirish', icon: 'search' },
    {
      id: 'films',
      label: ru ? 'Фильмы вместе' : 'Birga ko‘rilgan filmlar',
      icon: 'film',
      badge: count > 0 ? (count > 99 ? '99+' : String(count)) : '',
    },
    { id: 'rule', rule: true },
    { id: 'media', label: ru ? 'Медиа, ссылки и файлы' : 'Media, havola va fayllar', icon: 'image' },
    { id: 'mute', label: ru ? 'Отключить звук' : 'Ovozsiz qilish', icon: 'bell', hint: ru ? '8 ч' : '8 soat' },
    { id: 'background', label: ru ? 'Изменить фон чата' : 'Chat fonini o‘zgartirish', icon: 'wallpaper' },
    { id: 'rule-report', rule: true },
    { id: 'report', label: ru ? 'Пожаловаться' : 'Shikoyat qilish', icon: 'flag' },
    { id: 'block', label: ru ? 'Заблокировать' : 'Bloklash', icon: 'ban', danger: true },
    { id: 'clear', label: ru ? 'Очистить чат' : 'Chatni tozalash', icon: 'trash', danger: true },
  ];
};

const ChatHeaderMenu = ({ id, open, lang, filmCount = 0, onClose, onSelect }) => {
  const ru = lang === 'ru';
  const rootRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const onSelectRef = useRef(onSelect);
  onCloseRef.current = onClose;
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onCloseRef.current?.();
    };
    const onPointer = (event) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (rootRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest('.chat-header-more')) return;
      onCloseRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  const choose = (action) => {
    onSelectRef.current?.(action);
    onCloseRef.current?.();
  };

  return (
    <div
      ref={rootRef}
      id={id}
      className={`chat-header-menu-clip${open ? ' is-open' : ''}`}
      inert={open ? undefined : true}
      aria-hidden={open ? undefined : true}
    >
      <div className="chat-header-menu">
        <div className="chat-header-menu-body" role="menu" aria-label={ru ? 'Действия чата' : 'Chat amallari'}>
        {menuRows(ru, filmCount).map((row) => (
          row.rule ? (
            <div key={row.id} className="chat-header-menu-rule" role="separator" />
          ) : (
            <button
              key={row.id}
              type="button"
              role="menuitem"
              className={`chat-header-menu-item${row.danger ? ' is-danger' : ''}`}
              onClick={() => choose(row.id)}
            >
              <Icon>{ICONS[row.icon]}</Icon>
              <span className="chat-header-menu-label">{row.label}</span>
              {row.badge ? <span className="chat-header-menu-badge">{row.badge}</span> : null}
              {row.hint ? <span className="chat-header-menu-hint">{row.hint}</span> : null}
            </button>
          )
        ))}
        </div>
      </div>
    </div>
  );
};

export default ChatHeaderMenu;
