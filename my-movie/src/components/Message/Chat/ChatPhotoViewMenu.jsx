import { useEffect, useRef } from 'react';
import './ChatPhotoViewMenu.css';

const ChatPhotoViewMenu = ({ id, open, onClose }) => {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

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
          className="chat-photo-view-menu-shade"
          onClick={() => onCloseRef.current?.()}
        />
      ) : null}
      <div
        id={id}
        className={`chat-photo-view-menu-clip${open ? ' is-open' : ''}`}
        inert={open ? undefined : true}
        aria-hidden={open ? undefined : true}
      >
        <div className="chat-photo-view-menu" role="menu" />
      </div>
    </>
  );
};

export default ChatPhotoViewMenu;
