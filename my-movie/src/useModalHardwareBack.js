import { useEffect, useRef } from 'react';

/** Eng yuqoridagi modal: [page, playlist, 3-nuqta, share] */
const modalStack = [];
let skipPopClose = false;
let skipPopGen = 0;

const stackTop = () => modalStack[modalStack.length - 1];

const removeKey = (key) => {
  const i = modalStack.lastIndexOf(key);
  if (i >= 0) modalStack.splice(i, 1);
};

const withKey = (state, key) => ({
  ...(state && typeof state === 'object' ? state : {}),
  [key]: true,
});

const beginSkipPop = () => {
  skipPopClose = true;
  const gen = ++skipPopGen;
  window.setTimeout(() => {
    if (skipPopGen === gen) skipPopClose = false;
  }, 0);
};

/**
 * Oddiy modal uchun qurilma/browser «ortga»:
 * ochilganda history push; ortga → faqat eng yuqori modal yopiladi.
 */
export function useModalHardwareBack({
  historyKey,
  isOpen,
  onCloseFromHardware,
  /** true bo‘lsa ortga avval nested UI yopiladi (masalan confirm) */
  hasNested = false,
  onNestedBack,
}) {
  const ownedRef = useRef(false);
  const openRef = useRef(isOpen);
  const nestedRef = useRef(hasNested);
  const onCloseRef = useRef(onCloseFromHardware);
  const onNestedRef = useRef(onNestedBack);
  const key = String(historyKey || 'violetModal');

  openRef.current = isOpen;
  nestedRef.current = hasNested;
  onCloseRef.current = onCloseFromHardware;
  onNestedRef.current = onNestedBack;

  const markOpen = () => {
    if (ownedRef.current) return;
    ownedRef.current = true;
    modalStack.push(key);
    if (window.history.state?.[key]) return;
    window.history.pushState(withKey(window.history.state, key), '');
  };

  const releaseOwned = () => {
    if (!ownedRef.current) return false;
    ownedRef.current = false;
    if (stackTop() === key) modalStack.pop();
    else removeKey(key);
    beginSkipPop();
    window.history.back();
    return true;
  };

  const releaseHistory = () => {
    releaseOwned();
  };

  const releaseAll = () => {
    nestedRef.current = false;
    if (!releaseOwned()) onCloseRef.current?.();
  };

  const abandonHistory = () => {
    ownedRef.current = false;
    removeKey(key);
  };

  useEffect(() => {
    if (!isOpen) return undefined;

    markOpen();

    const onPopState = () => {
      if (skipPopClose) return;

      if (!openRef.current) {
        ownedRef.current = false;
        removeKey(key);
        return;
      }

      if (stackTop() !== key) return;

      if (nestedRef.current) {
        onNestedRef.current?.();
        beginSkipPop();
        if (!window.history.state?.[key]) window.history.go(1);
        ownedRef.current = true;
        return;
      }

      ownedRef.current = false;
      if (stackTop() === key) modalStack.pop();
      onCloseRef.current?.();
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      ownedRef.current = false;
      removeKey(key);
    };
  }, [isOpen, key]);

  return {
    releaseHistory,
    abandonHistory,
    releaseAll,
  };
}
