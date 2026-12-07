import React, { useEffect, useRef } from 'react';
import '../Chat/ChatHeaderMenu.css';

/** Guruh amallari. 1:1 menyu qatorlari bu yerga kirmaydi. */
const GroupChatHeaderMenu = ({ id, open, lang, onClose, onSelect }) => {
  const ru = lang === 'ru';
  const onCloseRef = useRef(onClose);
  const onSelectRef = useRef(onSelect);
  onCloseRef.current = onClose;
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onCloseRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      {open ? (
        <div
          className="chat-header-menu-shade"
          onClick={() => onCloseRef.current?.()}
        />
      ) : null}
      <div
        id={id}
        className={`chat-header-menu-clip${open ? ' is-open' : ''}`}
        inert={open ? undefined : true}
        aria-hidden={open ? undefined : true}
      >
        <div className="chat-header-menu">
          <div className="chat-header-menu-body" role="menu" aria-label={ru ? 'Действия группы' : 'Guruh amallari'} />
        </div>
      </div>
    </>
  );
};

export default GroupChatHeaderMenu;
