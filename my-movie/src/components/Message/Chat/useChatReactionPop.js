import { useEffect, useRef, useState } from 'react';

const reactionMap = (rows) => {
  const next = new Map();
  rows.forEach((item) => {
    const mine = new Map();
    (item.reactions || []).forEach((reaction) => {
      if (!reaction?.emoji) return;
      mine.set(String(reaction.userId || ''), reaction.emoji);
    });
    next.set(String(item.id), mine);
  });
  return next;
};

const useChatReactionPop = (messages = []) => {
  const knownReactionsRef = useRef(null);
  const primedRef = useRef(false);
  const [pop, setPop] = useState(null);

  useEffect(() => {
    if (!messages.length) {
      primedRef.current = false;
      knownReactionsRef.current = new Map();
      return undefined;
    }
    const next = reactionMap(messages);
    if (!primedRef.current) {
      primedRef.current = true;
      knownReactionsRef.current = next;
      return undefined;
    }
    let landed = null;
    next.forEach((mine, id) => {
      mine.forEach((emoji, userKey) => {
        const prev = knownReactionsRef.current?.get(id)?.get(userKey);
        if (prev !== emoji) landed = { id, userKey, emoji };
      });
    });
    knownReactionsRef.current = next;
    if (!landed) return undefined;
    setPop({ ...landed, token: `${landed.id}:${landed.userKey}:${landed.emoji}:${Date.now()}` });
    try {
      navigator.vibrate?.(18);
    } catch (_err) {
      // Qurilma tebranishni qo‘llamasa emoji animatsiyasi baribir yuradi.
    }
    return undefined;
  }, [messages]);

  return pop;
};

export default useChatReactionPop;
