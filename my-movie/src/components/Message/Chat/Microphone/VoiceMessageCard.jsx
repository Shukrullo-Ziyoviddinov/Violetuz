import { useEffect, useRef, useState } from 'react';
import { resolveApiBaseUrl } from '../../../../api/apiBase';
import { downloadRemoteFile } from '../../../../api/uploadsApi';
import { readChatVoiceFile, saveChatVoiceFile } from '../chatVideoFile';
import VoiceIcon from './VoiceIcons';
import { voiceTime } from './voiceWav';
import './Voice.css';

export default function VoiceMessageCard({ id, duration, url = '', blob, mine, status, senderName = '', lang = 'uz' }) {
  const player = useRef(null);
  const downloadRef = useRef(null);
  const playAfterRef = useRef(false);
  const wantPlayRef = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [heard, setHeard] = useState(false);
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
  const publicUrl = /^https?:\/\//i.test(String(url || '').trim()) ? String(url).trim() : '';
  const apiUrl = resolveApiBaseUrl() + '/messages/' + encodeURIComponent(id) + '/voice';
  const playSrc = localUrl || publicUrl || undefined;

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
    const next = URL.createObjectURL(file);
    setLocalUrl(next);
    setProgress(null);
    return () => URL.revokeObjectURL(next);
  }, [file]);

  useEffect(() => {
    if (!localUrl || !playAfterRef.current) return undefined;
    playAfterRef.current = false;
    const audio = player.current;
    if (!audio) return undefined;
    setError('');
    const timer = window.setTimeout(() => {
      audio.play().catch(() => setError('Ijro ochilmadi'));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [localUrl]);

  const download = async (playAfter = false) => {
    if (downloadRef.current) return;
    const controller = new AbortController();
    downloadRef.current = controller;
    playAfterRef.current = playAfter === true;
    setError('');
    setProgress(0);
    const pull = (src, withCredentials) => downloadRemoteFile(src, {
      signal: controller.signal,
      withCredentials,
      onProgress: (ratio) => setProgress(Math.min(99, Math.round(ratio * 100))),
    });
    try {
      let next;
      try {
        if (!publicUrl) throw new Error('no public url');
        next = await pull(publicUrl, false);
      } catch {
        next = await pull(apiUrl, true);
      }
      if (!(next instanceof Blob) || !next.size) throw new Error('Empty voice file');
      if (controller.signal.aborted) return;
      await saveChatVoiceFile(id, next);
      if (!controller.signal.aborted) setCached({ id, file: next });
    } catch {
      playAfterRef.current = false;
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
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    wantPlayRef.current = true;
    if (localUrl) {
      if (audio.error) audio.load();
      setError('');
      audio.play().catch(() => setError('Ijro ochilmadi'));
      return;
    }
    if (publicUrl) {
      setError('');
      audio.play().catch(() => {
        void download(true);
      });
      return;
    }
    void download(true);
  };

  return <div className="voice-ticket">
    <audio ref={player} preload="none" src={playSrc}
      onPlay={() => { setPlaying(true); setHeard(true); }}
      onPause={() => setPlaying(false)}
      onError={() => {
        setPlaying(false);
        if (localUrl) {
          setError('Ijro ochilmadi');
          return;
        }
        if (!wantPlayRef.current) return;
        void download(true);
      }}
      onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
      onEnded={() => { setPlaying(false); setPosition(0); }}
    />
    <div className="voice-ticket-stub">
      <button type="button" className="voice-button voice-ticket-play"
        aria-label={progress != null ? `${progress}%` : playSrc ? (playing ? 'Pauza' : 'Ovozli xabarni eshitish') : 'Yuklab olish'}
        disabled={progress != null || (file ? !localUrl : cached?.id !== id && !publicUrl)}
        onPointerDown={(event) => event.stopPropagation()} onClick={playSrc ? toggle : () => download(true)}>
        {progress != null ? <span className="voice-ticket-download-progress">{progress}%</span> : <VoiceIcon name={playSrc ? (playing ? 'pause' : 'play') : 'download'} size={25} />}
      </button>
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
