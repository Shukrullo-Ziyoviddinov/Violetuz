const paths = {
  download: <path d="M12 4v10m-4-4 4 4 4-4M6 19h12" />,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M6 11a6 6 0 0 0 12 0m-6 6v4m-3 0h6" /></>,
  lock: <><rect x="6" y="11" width="12" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  up: <path d="m7 14 5-5 5 5" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7" />,
  send: <path d="m3 10 18-7-7 18-3-8-8-3Zm8 3L21 3" />,
  play: <path fill="currentColor" stroke="none" d="M8 4.8a.8.8 0 0 1 1.2-.7l11 7.2a.8.8 0 0 1 0 1.4l-11 7.2a.8.8 0 0 1-1.2-.7Z" />,
  pause: <><path strokeWidth="3.5" d="M9 6v12m6-12v12" /></>,
};

export default function VoiceIcon({ name, size = 22 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

