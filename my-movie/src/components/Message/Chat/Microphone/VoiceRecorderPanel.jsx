import { useRef, useState } from 'react';
import VoiceIcon from './VoiceIcons';
import { voiceTime, VOICE_MAX_SECONDS } from './voiceWav';
import './Voice.css';

const peaks = [0.35, 0.62, 0.81, 0.4, 0.92, 0.58, 0.35, 0.76, 0.54, 0.98, 0.62, 0.5, 0.72, 0.42, 0.65, 0.31, 0.74, 0.42];

function VoiceBars({ level }) {
  return <span className="voice-bars" aria-hidden="true">{peaks.map((peak, index) =>
    <i key={index} style={{ height: Math.round(5 + peak * (10 + level * 17)) }} />
  )}</span>;
}

function VoiceButton({ icon, label, onClick, className = '', disabled }) {
  return <button type="button" className={'voice-button ' + className} aria-label={label} title={label} onClick={onClick} disabled={disabled}><VoiceIcon name={icon} /></button>;
}

function VoicePreview({ src }) {
  const audio = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  return <>
    <audio src={src} ref={audio} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
    <VoiceButton className="voice-primary" icon={playing ? 'pause' : 'play'} label={playing ? 'Pauza' : 'Eshitish'} onClick={() => {
      if (audio.current.paused) audio.current.play().catch(() => setError(true));
      else audio.current.pause();
    }} />
    {error ? <span role="status" className="voice-preview-error">Ijro ochilmadi</span> : null}
  </>;
}

export default function VoiceRecorderPanel({ recorder }) {
  const { phase, seconds, level, drag, preview, pause, resume, reset, send } = recorder;
  const viewRef = useRef(null);
  if (phase !== 'idle') {
    viewRef.current = { phase, seconds, level, drag, preview };
  }
  const view = phase === 'idle' ? viewRef.current : { phase, seconds, level, drag, preview };
  if (!view) {
    return <div className="voice-recorder is-idle" aria-hidden="true" />;
  }
  const frozen = phase === 'idle';
  const shown = view.phase;
  if (shown === 'starting' || shown === 'hold') {
    return <div className="voice-recorder voice-hold" aria-hidden={frozen || undefined}>
      <div className="voice-pill">
        <i className="voice-dot" />
        <b>{voiceTime(view.seconds)}</b>
        <VoiceBars level={view.level} />
        <span className="voice-hint"><i className="voice-hint-arrow" aria-hidden="true">‹</i> {shown === 'starting' ? 'Mikrofon ochilmoqda' : 'Bekor qilish uchun suring'}</span>
      </div>
      <div className="voice-hold-action" aria-hidden="true">
        <span className="voice-lock-guide"><VoiceIcon name="up" size={18} /><VoiceIcon name="lock" size={20} /></span>
        <span className="voice-red" style={{ transform: 'translateY(' + -view.drag + 'px)' }}><VoiceIcon name="mic" size={28} /></span>
      </div>
    </div>;
  }
  const review = shown === 'review';
  const busy = frozen || shown === 'pausing' || shown === 'resuming';
  const locked = shown === 'locked';
  return <div className="voice-recorder" aria-hidden={frozen || undefined}>
    <div className="voice-pill">
      <VoiceButton icon="trash" label="Yozuvni o‘chirish" className="voice-delete" onClick={reset} disabled={frozen} />
      {review ? <VoicePreview key={view.preview} src={view.preview} /> : <i className="voice-dot" />}
      {!review ? <b>{voiceTime(view.seconds)}</b> : null}
      <VoiceBars level={review ? 0.45 : view.level} />
      {review ? <b>{voiceTime(view.seconds)}</b> : null}
      <VoiceButton icon={review ? 'mic' : 'pause'} label={review ? 'Yozishni davom ettirish' : 'Yozishni pauza qilish'} onClick={review ? resume : pause} disabled={busy || (review && view.seconds >= VOICE_MAX_SECONDS)} />
    </div>
    <VoiceButton icon="send" label="Ovozli xabarni yuborish" className="voice-primary voice-send" disabled={busy} onClick={locked ? recorder.pauseAndSend : send} />
  </div>;
}

