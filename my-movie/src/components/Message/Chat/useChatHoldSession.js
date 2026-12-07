import { useCallback, useEffect, useRef, useState } from 'react';
import { useModalHardwareBack } from '../../../useModalHardwareBack';

const useChatHoldSession = ({ historyKey }) => {
  const [hold, setHold] = useState(null);
  const [reactionOpen, setReactionOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const holdRef = useRef(null);
  const holdUiRef = useRef(null);
  const reactionUiRef = useRef(null);
  const closeHoldRef = useRef(() => {});
  const dismissHoldRef = useRef(() => {});
  holdRef.current = hold;

  const closeHoldUi = useCallback(() => {
    setHold(null);
    setReactionOpen(false);
    setDeleteOpen(false);
    setPinOpen(false);
  }, []);

  dismissHoldRef.current = (after) => {
    if (holdUiRef.current?.close) {
      holdUiRef.current.close(after);
      return;
    }
    after?.();
  };

  const { releaseAll } = useModalHardwareBack({
    historyKey,
    isOpen: Boolean(hold),
    hasNested: reactionOpen || deleteOpen || pinOpen,
    onNestedBack: () => {
      if (reactionUiRef.current?.close) {
        reactionUiRef.current.close();
        return;
      }
      if (pinOpen) {
        setPinOpen(false);
        return;
      }
      setReactionOpen(false);
      setDeleteOpen(false);
    },
    onCloseFromHardware: () => dismissHoldRef.current(closeHoldUi),
  });

  const releaseHold = useCallback(() => {
    releaseAll();
    closeHoldUi();
  }, [closeHoldUi, releaseAll]);

  closeHoldRef.current = () => dismissHoldRef.current(releaseHold);

  const openHoldSheet = useCallback((payload) => {
    if (!payload?.id || String(payload.id).startsWith('local-')) return;
    setReactionOpen(false);
    setDeleteOpen(false);
    setPinOpen(false);
    setHold(payload);
  }, []);

  useEffect(() => {
    if (!hold) return undefined;
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      if (reactionUiRef.current?.close) {
        reactionUiRef.current.close();
        return;
      }
      if (pinOpen) {
        setPinOpen(false);
        return;
      }
      if (deleteOpen) {
        setDeleteOpen(false);
        return;
      }
      dismissHoldRef.current(releaseHold);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hold, deleteOpen, pinOpen, releaseHold]);

  return {
    hold,
    setHold,
    reactionOpen,
    setReactionOpen,
    deleteOpen,
    setDeleteOpen,
    pinOpen,
    setPinOpen,
    holdRef,
    holdUiRef,
    reactionUiRef,
    closeHoldRef,
    dismissHoldRef,
    closeHoldUi,
    releaseHold,
    openHoldSheet,
  };
};

export default useChatHoldSession;
