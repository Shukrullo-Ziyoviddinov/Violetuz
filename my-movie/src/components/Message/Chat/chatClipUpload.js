import { requestPresign, putFileToR2, deleteUpload } from '../../../api/uploadsApi';
import { retrySend } from './chatSendRetry';

const VIDEO_TYPES = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

const probeClip = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.style.cssText = 'position:fixed;left:-9999px;width:4px;height:4px;opacity:0;pointer-events:none';
  document.body.appendChild(video);
  let settled = false;
  let timer = 0;
  const finish = (error, value) => {
    if (settled) return;
    settled = true;
    window.clearTimeout(timer);
    URL.revokeObjectURL(url);
    video.removeAttribute('src');
    video.load();
    video.remove();
    if (error) reject(error);
    else resolve(value);
  };
  timer = window.setTimeout(() => finish(new Error('Video o‘qilmadi')), 12000);
  const paint = () => {
    const width = video.videoWidth || 0;
    const height = video.videoHeight || 0;
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    if (width < 2 || height < 2) {
      finish(new Error('Video o‘qilmadi'));
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')?.drawImage(video, 0, 0, width, height);
    canvas.toBlob((blob) => {
      if (!blob) {
        finish(new Error('Video o‘qilmadi'));
        return;
      }
      finish(null, { width, height, duration, poster: blob });
    }, 'image/jpeg', 0.82);
  };
  video.src = url;
  video.onerror = () => finish(new Error('Video o‘qilmadi'));
  video.onloadedmetadata = () => {
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const target = duration > 0.3 ? Math.min(0.15, duration / 2) : 0;
    let painted = false;
    const once = () => {
      if (painted) return;
      painted = true;
      window.clearTimeout(fallback);
      paint();
    };
    const fallback = window.setTimeout(once, 700);
    if (target === 0) {
      once();
      return;
    }
    video.onseeked = once;
    try {
      video.currentTime = target;
    } catch {
      once();
    }
  };
});

const uploadBlob = async (blob, contentType, filename, onProgress) => retrySend(async () => {
  const presign = await requestPresign({
    folder: 'chatClips',
    contentType,
    filename,
  });
  await putFileToR2(presign.uploadUrl, blob, presign.headers || { 'Content-Type': contentType }, {
    onProgress,
  });
  return presign.publicUrl;
});

const contentTypeOf = (file) => {
  const rawType = String(file?.type || '').split(';')[0].trim().toLowerCase();
  if (VIDEO_TYPES[rawType]) return rawType;
  const name = String(file?.name || '').toLowerCase();
  if (/\.(mp4|m4v)$/.test(name)) return 'video/mp4';
  if (/\.mov$/.test(name)) return 'video/quicktime';
  if (/\.webm$/.test(name)) return 'video/webm';
  return '';
};

export const prepareChatClip = async (file) => {
  const contentType = contentTypeOf(file);
  if (!contentType) throw new Error('Video turi qo‘llab-quvvatlanmaydi');
  const ext = VIDEO_TYPES[contentType] || 'mp4';
  const ready = file.type === contentType
    ? file
    : new File([file], file.name || `chat.${ext}`, { type: contentType });
  const meta = await probeClip(ready);
  return {
    file: ready,
    contentType,
    ext,
    width: meta.width,
    height: meta.height,
    duration: Math.round(Math.min(7200, Math.max(0, meta.duration)) * 10) / 10,
    wide: meta.width > meta.height,
    posterBlob: meta.poster,
    posterUrl: URL.createObjectURL(meta.poster),
  };
};

export const uploadChatClip = async (clip, onProgress) => {
  const poster = await uploadBlob(clip.posterBlob, 'image/jpeg', 'poster.jpg');
  try {
    const url = await uploadBlob(clip.file, clip.contentType, `chat.${clip.ext}`, onProgress);
    return {
      url,
      poster,
      width: clip.width,
      height: clip.height,
      duration: clip.duration,
    };
  } catch (err) {
    deleteUpload({ url: poster }).catch(() => {});
    throw err;
  }
};
