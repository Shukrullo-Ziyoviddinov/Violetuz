import { useEffect, useRef, useState } from 'react';
import { makeVoiceWav, VOICE_MAX_SECONDS } from './voiceWav';

const openMic = () => navigator.mediaDevices.getUserMedia({
  audio: {
    channelCount: 1,
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
  },
});

const stopMic = (session) => {
  session.source?.disconnect();
  session.source = null;
  session.stream?.getTracks().forEach((track) => track.stop());
  session.stream = null;
};

const releaseMic = (session) => {
  stopMic(session);
  session.node?.disconnect();
  session.context.close().catch(() => {});
};

export default function useVoiceRecorder(onSend) {
  const [phase, setPhase] = useState('idle');
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [drag, setDrag] = useState(0);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const sessionRef = useRef(null);
  const phaseRef = useRef('idle');
  const urlRef = useRef('');
  const gesture = useRef(null);

  const switchTo = (next) => {
    phaseRef.current = next;
    setPhase(next);
  };

  const dispose = () => {
    const session = sessionRef.current;
    sessionRef.current = null;
    gesture.current = null;
    if (session) {
      clearTimeout(session.pauseTimer);
      session.request?.abort();
      releaseMic(session);
    }
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = '';
  };

  useEffect(() => () => {
    dispose();
  }, []);

  const reset = () => {
    dispose();
    setPreview('');
    setSeconds(0);
    setLevel(0);
    setDrag(0);
    setError('');
    switchTo('idle');
  };

  const finishPause = (session) => {
    if (sessionRef.current !== session || phaseRef.current !== 'pausing') return;
    clearTimeout(session.pauseTimer);
    if (session.count < session.context.sampleRate / 4) {
      reset();
      return;
    }
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    stopMic(session);
    session.blob = makeVoiceWav(session.chunks, session.count, session.context.sampleRate);
    urlRef.current = URL.createObjectURL(session.blob);
    setPreview(urlRef.current);
    setSeconds(session.count / session.context.sampleRate);
    switchTo('review');
    if (session.sendAfterPause) {
      session.sendAfterPause = false;
      void send();
    }
  };

  const pause = () => {
    const session = sessionRef.current;
    if (!session?.node || !['hold', 'locked'].includes(phaseRef.current)) return;
    switchTo('pausing');
    session.node.port.postMessage('pause');
    session.pauseTimer = setTimeout(() => finishPause(session), 500);
  };

  const connectMic = (session) => {
    session.source = session.context.createMediaStreamSource(session.stream);
    session.source.connect(session.node);
    session.stream.getAudioTracks().forEach((track) => {
      track.addEventListener('ended', () => {
        if (sessionRef.current === session) pause();
      }, { once: true });
    });
  };

  const captureMic = (session) => openMic().then((stream) => {
    if (sessionRef.current === session && ['starting', 'resuming'].includes(phaseRef.current)) session.stream = stream;
    else stream.getTracks().forEach((track) => track.stop());
  });

  const start = async (locked) => {
    if (phaseRef.current !== 'idle') return;
    setError('');
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext || !navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) {
      setError('Bu brauzerda mikrofon ishlamaydi');
      return;
    }
    let session;
    try {
      const context = new AudioContext({ sampleRate: 48000 });
      session = { context, chunks: [], count: 0, id: crypto.randomUUID(), tick: 0, locked };
      sessionRef.current = session;
      switchTo('starting');
      const resume = context.resume();
      await Promise.all([resume, captureMic(session)]);
      if (sessionRef.current !== session) return;
      await context.audioWorklet.addModule(new URL('./voiceCapture.worklet.js', import.meta.url));
      if (sessionRef.current !== session) return;
      const node = new AudioWorkletNode(context, 'chat-voice-capture', {
        channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1],
      });
      // This processor writes no output, so the microphone is never played live.
      node.connect(context.destination);
      session.node = node;
      node.port.onmessage = ({ data }) => {
        if (sessionRef.current !== session) return;
        if (data === 'paused') {
          finishPause(session);
          return;
        }
        if (!['hold', 'locked', 'pausing'].includes(phaseRef.current)) return;
        const remaining = context.sampleRate * VOICE_MAX_SECONDS - session.count;
        const samples = data.subarray(0, Math.max(0, remaining));
        if (samples.length) {
          session.chunks.push(samples);
          session.count += samples.length;
        }
        const elapsed = session.count / context.sampleRate;
        if (performance.now() - session.tick > 90 || elapsed >= VOICE_MAX_SECONDS) {
          session.tick = performance.now();
          setSeconds(elapsed);
          let energy = 0;
          for (const sample of samples) energy += sample * sample;
          setLevel(Math.min(1, Math.sqrt(energy / (samples.length || 1)) * 5));
        }
        if (elapsed >= VOICE_MAX_SECONDS) pause();
      };
      connectMic(session);
      switchTo(session.locked ? 'locked' : 'hold');
    } catch {
      if (session && sessionRef.current !== session) return;
      reset();
      setError('Mikrofonni ochib bo‘lmadi. Brauzer ruxsatini tekshiring.');
    }
  };

  const resume = async () => {
    const session = sessionRef.current;
    if (phaseRef.current !== 'review' || !session || session.count >= session.context.sampleRate * VOICE_MAX_SECONDS) return;
    setError('');
    switchTo('resuming');
    try {
      await Promise.all([session.context.resume(), captureMic(session)]);
      if (sessionRef.current !== session) return;
      connectMic(session);
      session.id = crypto.randomUUID();
      switchTo('locked');
      session.node.port.postMessage('resume');
    } catch {
      if (sessionRef.current !== session) return;
      stopMic(session);
      setError('Mikrofonni qayta ochib bo‘lmadi. Yozilgan qismini yuborishingiz mumkin.');
      switchTo('review');
    }
  };

  const send = async () => {
    const session = sessionRef.current;
    if (phaseRef.current !== 'review' || !session?.blob) return;
    switchTo('sending');
    setError('');
    session.request = new AbortController();
    try {
      await onSend(session.blob, session.id, session.request.signal);
      if (sessionRef.current === session) reset();
    } catch (err) {
      if (sessionRef.current !== session) return;
      setError(err.userMessage || 'Yuborilmadi. Internetni tekshirib, qayta urinib ko‘ring.');
      switchTo('review');
    }
  };

  const pointerDown = (event) => {
    if (!event.isPrimary || event.button !== 0 || phaseRef.current !== 'idle') return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    void start(false);
  };

  const pointerMove = (event) => {
    const origin = gesture.current;
    const session = sessionRef.current;
    if (origin?.id !== event.pointerId || !session || session.locked) return;
    const rise = Math.max(0, origin.y - event.clientY);
    setDrag(Math.min(68, rise));
    if (rise >= 68) {
      session.locked = true;
      if (phaseRef.current === 'hold') switchTo('locked');
      navigator.vibrate?.(35);
    } else if (origin.x - event.clientX >= 84) {
      reset();
    }
  };

  const pointerEnd = (event) => {
    if (gesture.current?.id !== event.pointerId) return;
    gesture.current = null;
    setDrag(0);
    if (sessionRef.current?.locked) return;
    if (phaseRef.current === 'starting' || event.type === 'pointercancel') reset();
    else pause();
  };

  return {
    phase, seconds, level, drag, preview, error, pause, resume, reset, send,
    pauseAndSend: () => {
      if (phaseRef.current !== 'locked' || !sessionRef.current) return;
      sessionRef.current.sendAfterPause = true;
      pause();
    },
    micProps: {
      onContextMenu: (event) => event.preventDefault(),
      onPointerDown: pointerDown,
      onPointerMove: pointerMove,
      onPointerUp: pointerEnd,
      onPointerCancel: pointerEnd,
      onLostPointerCapture: pointerEnd,
      onClick: (event) => { if (event.detail === 0) void start(true); },
    },
  };
}

