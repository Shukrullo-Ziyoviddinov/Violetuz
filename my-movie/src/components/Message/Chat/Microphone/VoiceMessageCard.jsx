import { useEffect, useRef, useState } from 'react';
import { resolveApiBaseUrl } from '../../../../api/apiBase';
import VoiceIcon from './VoiceIcons';
import { voiceTime } from './voiceWav';
import './Voice.css';

export default function VoiceMessageCard({ id, duration, blob, mine, status }) {
  const player = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [heard, setHeard] = useState(false);
  const ticketNumber = String(parseInt(id.slice(-4), 16) % 10000).padStart(4, '0');
  const [position, setPosition] = useState(0);
  const [error, setError] = useState(false);
  const [localUrl, setLocalUrl] = useState('');
  useEffect(() => {
    if (!blob) return undefined;
    const url = URL.createObjectURL(blob);
    setLocalUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  const toggle = () => {
    const audio = player.current;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    if (audio.error) audio.load();
    setError(false);
    audio.play().catch(() => setError(true));
  };

  return <div className="voice-ticket">
    <audio ref={player} crossOrigin={blob ? undefined : 'use-credentials'} preload="none"
      src={blob ? localUrl || undefined : resolveApiBaseUrl() + '/messages/' + encodeURIComponent(id) + '/voice'}
      onPlay={() => { setPlaying(true); setHeard(true); }}
      onPause={() => setPlaying(false)}
      onError={() => { setPlaying(false); setError(true); }}
      onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
      onEnded={() => { setPlaying(false); setPosition(0); }}
    />
    <div className="voice-ticket-stub">
      <button type="button" className="voice-button voice-ticket-play" aria-label={playing ? 'Pauza' : 'Ovozli xabarni eshitish'}
        disabled={Boolean(blob && !localUrl)}
        onPointerDown={(event) => event.stopPropagation()} onClick={toggle}>
        <VoiceIcon name={playing ? 'pause' : 'play'} />
      </button>
      <strong>№ {ticketNumber}</strong>
      <small>1 KISHILIK</small>
    </div>
    <div className="voice-ticket-info">
      <small>VIOLETPLAY · CHIPTA</small>
      <strong>Ovozli xabar {!mine && !heard ? <i className="voice-ticket-dot" /> : null}</strong>
      <div className="voice-ticket-track" aria-hidden="true">
        {Array.from({ length: 20 }, (_, index) => <i key={index} className={position / duration > index / 20 ? 'is-played' : ''} />)}
      </div>
      <div className="voice-ticket-meta">
        <span>{error ? 'Ijro ochilmadi' : (position ? voiceTime(position) + ' / ' : '') + voiceTime(duration)}</span>
        {status}
      </div>
    </div>
  </div>;
}

