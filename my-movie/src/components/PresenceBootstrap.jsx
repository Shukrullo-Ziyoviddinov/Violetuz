import { useEffect } from 'react';
import { openPresenceStream } from '../api/presenceApi';
import { useAuth } from '../context/AuthContext';

const isImmediateChatRoute = () => {
  if (typeof window === 'undefined') return false;
  return /^\/(?:messages|chats|groups)(?:\/|$)/i.test(window.location.pathname || '');
};

/** Hisob ochiq turgan har bir sahifada odamni onlayn qiladi. */
const PresenceBootstrap = () => {
  const { authReady, isLoggedIn, profile } = useAuth();
  const userId = String(profile?.id || '').trim();

  useEffect(() => {
    if (!authReady || !isLoggedIn || !userId) return undefined;
    let close = null;
    const delayMs = isImmediateChatRoute() ? 0 : 1800;
    const timerId = window.setTimeout(() => {
      close = openPresenceStream({
        onChange: (item) => {
          window.dispatchEvent(new CustomEvent('violet-presence', { detail: item }));
        },
      });
    }, delayMs);
    return () => {
      window.clearTimeout(timerId);
      close?.();
    };
  }, [authReady, isLoggedIn, userId]);

  return null;
};

export default PresenceBootstrap;
