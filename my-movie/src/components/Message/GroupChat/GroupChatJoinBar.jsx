import React, { useState } from 'react';
import { requestOpenAuthModal } from '../../../authModalBridge';
import './GroupChatJoinBar.css';

const GroupChatJoinBar = ({ lang, busy = false, loggedIn = false, onJoin, tone = 'brand', embedded = false }) => {
  const ru = lang === 'ru';
  const [pending, setPending] = useState(false);
  const wait = busy || pending;
  const label = ru ? 'Подписаться' : 'Obuna bo‘lish';

  const click = async (event) => {
    event?.stopPropagation?.();
    if (wait) return;
    if (!loggedIn) {
      requestOpenAuthModal('register');
      return;
    }
    setPending(true);
    try {
      await onJoin?.();
    } finally {
      setPending(false);
    }
  };

  return (
    <div className={`group-chat-join-wrap${embedded ? ' is-embedded' : ' chat-composer-wrap'}`}>
      <button
        type="button"
        className={`group-chat-join-btn${tone === 'white' ? ' is-white' : ''}`}
        disabled={wait}
        onClick={click}
      >
        {wait ? (ru ? 'Подписка…' : 'Obuna…') : label}
      </button>
    </div>
  );
};

export default GroupChatJoinBar;
