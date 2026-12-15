import React, { useCallback, useEffect, useRef, useState } from 'react';
import { downloadRemoteFile } from '../../api/uploadsApi';
import './PostMediaDownload.css';

const PHASE = {
  IDLE: 'idle',
  LOADING: 'loading',
  DONE: 'done',
  REVERTING: 'reverting',
};

const RING_SIZE = 28;
const RING_STROKE = 2.4;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRC = 2 * Math.PI * RING_RADIUS;
const DONE_HOLD_MS = 900;
const REVERT_MS = 650;

const fileNameOf = (url, postId, index) => {
  const raw = String(url || '').split('?')[0];
  const fromUrl = raw.split('/').pop() || '';
  const ext = (fromUrl.match(/\.([a-z0-9]{2,5})$/i) || [])[1] || 'jpg';
  if (fromUrl && /\.[a-z0-9]{2,5}$/i.test(fromUrl)) return fromUrl;
  return `post-${postId ?? 'media'}-${index + 1}.${ext}`;
};

const saveBlob = (blob, name) => {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = name;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
};

const PostMediaDownload = ({ url, postId, index = 0 }) => {
  const [phase, setPhase] = useState(PHASE.IDLE);
  const [progress, setProgress] = useState(0);
  const abortRef = useRef(null);
  const doneTimerRef = useRef(null);
  const revertTimerRef = useRef(null);

  const clearTimers = () => {
    if (doneTimerRef.current) window.clearTimeout(doneTimerRef.current);
    if (revertTimerRef.current) window.clearTimeout(revertTimerRef.current);
    doneTimerRef.current = null;
    revertTimerRef.current = null;
  };

  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    clearTimers();
    setPhase(PHASE.IDLE);
    setProgress(0);
  }, [url, index]);

  useEffect(() => () => {
    abortRef.current?.abort();
    clearTimers();
  }, []);

  const finishSuccess = useCallback(() => {
    setProgress(100);
    setPhase(PHASE.DONE);
    doneTimerRef.current = window.setTimeout(() => {
      setPhase(PHASE.REVERTING);
      doneTimerRef.current = null;
      revertTimerRef.current = window.setTimeout(() => {
        setPhase(PHASE.IDLE);
        setProgress(0);
        revertTimerRef.current = null;
      }, REVERT_MS);
    }, DONE_HOLD_MS);
  }, []);

  const handleDownload = async (event) => {
    event.stopPropagation();
    if (phase !== PHASE.IDLE || !url) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase(PHASE.LOADING);
    setProgress(0);
    try {
      const blob = await downloadRemoteFile(url, {
        signal: controller.signal,
        onProgress: (ratio) => {
          setProgress(Math.min(99, Math.round(ratio * 100)));
        },
      });
      saveBlob(blob, fileNameOf(url, postId, index));
      finishSuccess();
    } catch (error) {
      if (error?.name === 'AbortError') return;
      setPhase(PHASE.IDLE);
      setProgress(0);
    } finally {
      abortRef.current = null;
    }
  };

  const offset = RING_CIRC * (1 - Math.min(1, Math.max(0, progress) / 100));
  const busy = phase === PHASE.LOADING;

  return (
    <button
      type="button"
      className={`post-media-modal-icon post-media-download is-${phase}`}
      onClick={handleDownload}
      disabled={busy}
      aria-label="Download"
    >
      <span className="post-media-download-wrap">
        {(phase === PHASE.LOADING || phase === PHASE.DONE || phase === PHASE.REVERTING) ? (
          <svg className="post-media-download-ring" viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`} aria-hidden="true">
            <circle
              className="post-media-download-ring-track"
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="none"
              strokeWidth={RING_STROKE}
            />
            <circle
              className="post-media-download-ring-progress"
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="none"
              strokeWidth={RING_STROKE}
              strokeDasharray={RING_CIRC}
              strokeDashoffset={offset}
              transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
            />
          </svg>
        ) : null}
        <span className="post-media-download-face">
          {phase === PHASE.DONE || phase === PHASE.REVERTING ? (
            <i className={`fa-solid fa-check post-media-download-check${phase === PHASE.REVERTING ? ' is-out' : ''}`} />
          ) : null}
          {phase === PHASE.IDLE || phase === PHASE.LOADING || phase === PHASE.REVERTING ? (
            <i className={`fa-solid fa-download post-media-download-icon${phase === PHASE.REVERTING ? ' is-in' : ''}${phase === PHASE.LOADING ? ' is-busy' : ''}`} />
          ) : null}
        </span>
      </span>
    </button>
  );
};

export default PostMediaDownload;
