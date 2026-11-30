import { useEffect, useRef, useState } from 'react';
import { resolveApiBaseUrl } from '../../../../api/apiBase';
import { downloadRemoteFile } from '../../../../api/uploadsApi';
import { readChatVoiceFile, saveChatVoiceFile } from '../chatVideoFile';
import VoiceIcon from './VoiceIcons';
import { voiceTime } from './voiceWav';
import './Voice.css';

export default function VoiceMessageCard({ id, duration, blob, mine, status, senderName = '', lang = 'uz' }) {
  const player = useRef(null);
  const downloadRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [heard, setHeard] = useState(false);
  const ticketNumber = String(parseInt(id.slice(-4), 16) % 10000).padStart(4, '0');
  const [position, setPosition] = useState(0);
  const [error, setError] = useState('');
  const [cached, setCached] = useState(null);
  const [localUrl, setLocalUrl] = useState('');
  const [progress, setProgress] = useState(null);
  const file = blob || (cached?.id === id ? cached.file : null);
  const ru = lang === 'ru';
  const person = String(senderName || '').trim() || (ru ? 'Собеседник' : 'Suhbatdosh');
  const who = mine ? (ru ? 'От вас' : 'Sizdan') : (ru ? `От ${person}` : `${person}dan`);
  const label = ru ? 'голосовое' : 'ovozli xabar';

  useEffect(() => {
    if (blob) return undefined;
    let active = true;
    void readChatVoiceFile(id).then((file) => {
      if (active) setCached({ id, file });
    });
    return () => {
      active = false;
      downloadRef.current?.abort();
      downloadRef.current = null;
    };
  }, [blob, id]);

  useEffect(() => {
    if (!file) return undefined;
    const url = URL.createObjectURL(file);
    setLocalUrl(url);
    setProgress(null);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const remoteUrl = resolveApiBaseUrl() + '/messages/' + encodeURIComponent(id) + '/voice';
  const download = async () => {
    if (downloadRef.current) return;
    const controller = new AbortController();
    downloadRef.current = controller;
    setError('');
    setProgress(0);
    try {
      const file = await downloadRemoteFile(remoteUrl, {
        signal: controller.signal,
        withCredentials: true,
        onProgress: (ratio) => setProgress(Math.min(99, Math.round(ratio * 100))),
      });
      if (!(file instanceof Blob) || !file.size) throw new Error('Empty voice file');
      if (controller.signal.aborted) return;
      await saveChatVoiceFile(id, file);
      if (!controller.signal.aborted) setCached({ id, file });
    } catch {
      if (!controller.signal.aborted) {
        setError('Yuklab bo‘lmadi');
        setProgress(null);
      }
    } finally {
      if (downloadRef.current === controller) {
        downloadRef.current = null;
      }
    }
  };

  const toggle = () => {
    const audio = player.current;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    if (audio.error) audio.load();
    setError('');
    audio.play().catch(() => setError('Ijro ochilmadi'));
  };

  return <div className="voice-ticket">
    <audio ref={player} preload="auto" src={localUrl || undefined}
      onPlay={() => { setPlaying(true); setHeard(true); }}
      onPause={() => setPlaying(false)}
      onError={() => { setPlaying(false); setError('Ijro ochilmadi'); }}
      onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
      onEnded={() => { setPlaying(false); setPosition(0); }}
    />
    <div className="voice-ticket-stub">
      <button type="button" className="voice-button voice-ticket-play"
        aria-label={progress != null ? `${progress}%` : localUrl ? (playing ? 'Pauza' : 'Ovozli xabarni eshitish') : 'Yuklab olish'}
        disabled={progress != null || (file ? !localUrl : cached?.id !== id)}
        onPointerDown={(event) => event.stopPropagation()} onClick={localUrl ? toggle : download}>
        {progress != null ? <span className="voice-ticket-download-progress">{progress}%</span> : <VoiceIcon name={localUrl ? (playing ? 'pause' : 'play') : 'download'} size={25} />}
      </button>
      <strong>№ {ticketNumber}</strong>
      <small>1 KISHILIK</small>
    </div>
    <div className="voice-ticket-info">
      <strong>
        <span className="voice-ticket-who">{who}</span>
        <span className="voice-ticket-label">{label}</span>
        {!mine && !heard ? <i className="voice-ticket-dot" /> : null}
      </strong>
      <div className="voice-ticket-track" aria-hidden="true">
        {Array.from({ length: 20 }, (_, index) => <i key={index} className={position / duration > index / 20 ? 'is-played' : ''} />)}
      </div>
      <div className="voice-ticket-meta">
        <span>{error || voiceTime(playing || position > 0 ? position : duration)}</span>
        {status}
      </div>
    </div>
  </div>;
}

