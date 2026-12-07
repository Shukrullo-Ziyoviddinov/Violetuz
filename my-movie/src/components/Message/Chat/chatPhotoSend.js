import { fetchChatThread, sendChatMessage } from '../../../api/messagesApi';
import { deleteUpload, putFileToR2, requestPresign } from '../../../api/uploadsApi';
import { outboxDrop, outboxPatch, outboxPut, outboxRows } from './chatMediaOutbox';
import { loadOutboxJobs, saveOutboxJob } from './chatOutboxPersist';
import { canRetrySend, retrySend } from './chatSendRetry';

const PHOTO_MAX = 10;
const PHOTO_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
};

const jobs = new Map();
const running = new Set();

const photoKey = (urls) => (Array.isArray(urls) ? urls : [])
  .map((item) => String(item?.url || item || '').trim())
  .filter((url) => url && !url.startsWith('blob:'))
  .join('|');

export const savedPhotoSendKey = (row) => photoKey(row?.photos);

const preparePhotoFile = async (file) => {
  const type = String(file?.type || '').split(';')[0].trim().toLowerCase();
  if (PHOTO_TYPES[type]) {
    return file.type === type ? file : new File([file], file.name || `chat.${PHOTO_TYPES[type]}`, { type });
  }
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  bitmap.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!blob) throw new Error('Rasm o‘qilmadi');
  return new File([blob], 'chat.jpg', { type: 'image/jpeg' });
};

const previewUrls = (files, localId, roomKey) => {
  const shown = outboxRows(roomKey).find((row) => row.id === localId);
  const existing = Array.isArray(shown?.photos) ? shown.photos.filter((url) => String(url).startsWith('blob:')) : [];
  if (existing.length === files.length) return existing;
  const known = jobs.get(localId)?.previews;
  if (Array.isArray(known) && known.length === files.length) return known;
  return files.map((file) => URL.createObjectURL(file));
};

const pendingRow = (job, photos, extra = {}) => ({
  id: job.localId,
  senderId: job.senderId,
  recipientId: job.userId,
  groupId: job.groupId || '',
  text: '',
  photos,
  photoLocal: photos,
  createdAt: job.createdAt,
  status: 'sending',
  ...extra,
});

const dropJob = (localId) => {
  const job = jobs.get(localId);
  if (!job) return;
  jobs.delete(localId);
  (job.previews || []).forEach((url) => {
    if (String(url).startsWith('blob:')) URL.revokeObjectURL(url);
  });
};

const deliverPhotos = async (ctx) => {
  const {
    files,
    userId,
    senderId,
    localId,
    roomKey,
    groupId = '',
    createdAt,
    messagesRef,
    setMessages,
    upsertMessage,
    keepLocalPhotos,
    stashPhotoFiles,
    onPhotoSaved,
    postPhotos,
    attempt = 0,
  } = ctx;
  if (!files?.length || !localId || !roomKey || running.has(localId)) return;
  running.add(localId);
  const previews = previewUrls(files, localId, roomKey);
  const job = {
    ...jobs.get(localId),
    files,
    previews,
    userId,
    senderId,
    localId,
    roomKey,
    groupId,
    createdAt,
    postPhotos,
  };
  jobs.set(localId, job);
  outboxPut(roomKey, pendingRow(job, previews, { sendError: '' }));
  await saveOutboxJob({
    kind: 'photos',
    roomKey,
    localId,
    senderId,
    userId,
    peerId: userId,
    groupId,
    createdAt,
    files,
  });
  const uploaded = [];
  const readyFiles = [];
  let handedOff = false;
  try {
    for (let index = 0; index < files.length; index += 1) {
      const ready = await preparePhotoFile(files[index]);
      const ext = PHOTO_TYPES[ready.type] || 'jpg';
      const presign = await retrySend(async () => {
        const signed = await requestPresign({
          folder: 'chatPhotos',
          contentType: ready.type,
          filename: `chat.${ext}`,
        });
        await putFileToR2(signed.uploadUrl, ready, signed.headers || { 'Content-Type': ready.type }, {
          onProgress: (ratio) => {
            const progress = Math.max(1, Math.min(99, Math.round(((index + (Number(ratio) || 0)) / files.length) * 100)));
            outboxPatch(roomKey, localId, { progress });
          },
        });
        return signed;
      });
      readyFiles.push(ready);
      uploaded.push(presign.publicUrl);
      outboxPatch(roomKey, localId, {
        progress: Math.max(1, Math.min(99, Math.round(((index + 1) / files.length) * 100))),
      });
    }
    const key = photoKey(uploaded);
    outboxPatch(roomKey, localId, { remotePhotos: uploaded, progress: 99 });
    handedOff = true;
    stashPhotoFiles?.(key, readyFiles);
    const send = postPhotos || ((list) => sendChatMessage(userId, '', null, '', '', null, list));
    const saved = await send(uploaded);
    if (!saved?.id) throw new Error('Rasm saqlanmadi');
    let photoLocal = messagesRef.current.find((item) => item.id === saved.id)?.photoLocal;
    if (!photoLocal?.length && keepLocalPhotos) {
      photoLocal = await keepLocalPhotos(saved.id, readyFiles);
    }
    setMessages((current) => upsertMessage(current, {
      ...saved,
      photos: saved.photos?.length ? saved.photos : uploaded,
      ...(photoLocal?.length ? { photoLocal } : {}),
    }));
    onPhotoSaved?.(localId, saved.id);
    outboxDrop(roomKey, localId);
    window.requestAnimationFrame(() => dropJob(localId));
  } catch (err) {
    const key = photoKey(uploaded);
    const savedAlready = key && messagesRef.current.some((item) => photoKey(item.photos) === key);
    if (savedAlready) {
      const saved = messagesRef.current.find((item) => photoKey(item.photos) === key);
      if (saved?.id && readyFiles?.length && keepLocalPhotos && !saved.photoLocal?.length) {
        const photoLocal = await keepLocalPhotos(saved.id, readyFiles);
        if (photoLocal?.length) {
          setMessages((current) => upsertMessage(current, { ...saved, photoLocal }));
        }
      }
      outboxDrop(roomKey, localId);
      window.requestAnimationFrame(() => dropJob(localId));
      return;
    }
    if (attempt < 5 && canRetrySend(err)) {
      outboxPatch(roomKey, localId, { status: 'sending', sendError: '', progress: Math.max(1, Number(outboxRows(roomKey).find((row) => row.id === localId)?.progress) || 1) });
      window.setTimeout(() => {
        void deliverPhotos({ ...ctx, attempt: attempt + 1 });
      }, 1200 * (attempt + 1));
      return;
    }
    const rejected = !handedOff || (err?.status >= 400 && err.status < 500 && err.status !== 401 && err.status !== 403);
    if (rejected || !key) {
      uploaded.forEach((url) => deleteUpload({ url }).catch(() => {}));
    }
    outboxPatch(roomKey, localId, {
      status: 'failed',
      sendError: err?.message || '',
      progress: undefined,
      ...(rejected || !key ? { remotePhotos: undefined } : { remotePhotos: uploaded }),
    });
  } finally {
    running.delete(localId);
  }
};

export const deliverChatPhotos = async ({
  files,
  reuseId = '',
  userId,
  senderId,
  roomKey,
  groupId = '',
  messagesRef,
  setMessages,
  upsertMessage,
  nextId,
  keepLocalPhotos,
  stashPhotoFiles,
  onPhotoSaved,
  postPhotos,
}) => {
  const picked = Array.from(files || []).filter((file) => file instanceof Blob && file.size).slice(0, PHOTO_MAX);
  if (!picked.length || !userId || !senderId || !roomKey) return;
  const localId = reuseId || nextId();
  if (!localId || running.has(localId)) return;
  const existing = jobs.get(localId);
  const createdAt = existing?.createdAt || new Date().toISOString();
  const previews = previewUrls(picked, localId, roomKey);
  jobs.set(localId, {
    files: picked,
    previews,
    userId,
    senderId,
    localId,
    roomKey,
    groupId,
    createdAt,
    postPhotos,
  });
  outboxPut(roomKey, pendingRow(jobs.get(localId), previews));
  await saveOutboxJob({
    kind: 'photos',
    roomKey,
    localId,
    senderId,
    userId,
    peerId: userId,
    groupId,
    createdAt,
    files: picked,
  });
  await deliverPhotos({
    files: picked,
    userId,
    senderId,
    localId,
    roomKey,
    groupId,
    createdAt,
    messagesRef,
    setMessages,
    upsertMessage,
    keepLocalPhotos,
    stashPhotoFiles,
    onPhotoSaved,
    postPhotos,
  });
};

export const retryChatPhoto = (localId, hooks) => {
  const job = jobs.get(localId);
  if (!job || !hooks) return false;
  const roomKey = job.roomKey;
  const row = outboxRows(roomKey).find((item) => item.id === localId)
    || hooks.pendingRef?.current?.find((item) => item.id === localId);
  if (row?.status !== 'failed') return false;
  const key = photoKey(row.remotePhotos);
  if (key && hooks.messagesRef.current.some((item) => photoKey(item.photos) === key)) {
    outboxDrop(roomKey, localId);
    window.requestAnimationFrame(() => dropJob(localId));
    return true;
  }
  outboxPatch(roomKey, localId, { status: 'sending', sendError: '', progress: 0 });
  void (async () => {
    if (key) {
      try {
        const found = hooks.fetchSaved
          ? await hooks.fetchSaved(key)
          : ((await fetchChatThread(job.userId))?.messages || []).find((item) => photoKey(item.photos) === key);
        if (found?.id) {
          const files = (job.files || []).filter((blob) => blob instanceof Blob && blob.size);
          hooks.stashPhotoFiles?.(photoKey(found.photos), files);
          let photoLocal = found.photoLocal;
          if (!photoLocal?.length && hooks.keepLocalPhotos) {
            photoLocal = await hooks.keepLocalPhotos(found.id, files);
          }
          hooks.setMessages((current) => hooks.upsertMessage(current, {
            ...found,
            ...(photoLocal?.length ? { photoLocal } : {}),
          }));
          outboxDrop(roomKey, localId);
          window.requestAnimationFrame(() => dropJob(localId));
          return;
        }
      } catch {
        /* Tarmoq javob bermasa, rasm qayta yuklanadi. */
      }
    }
    await deliverPhotos({
      files: job.files,
      userId: job.userId,
      senderId: job.senderId,
      localId,
      roomKey,
      groupId: job.groupId,
      createdAt: job.createdAt,
      postPhotos: job.postPhotos,
      ...hooks,
    });
  })();
  return true;
};

export const resumePhotoJobs = (roomKey, hooks) => {
  void loadOutboxJobs(roomKey).then((list) => {
    (list || []).forEach((job) => {
      if (job?.kind !== 'photos' || job.localId == null || jobs.has(job.localId) || running.has(job.localId)) return;
      const files = (job.files || []).filter((blob) => blob instanceof Blob && blob.size);
      if (!files.length) return;
      const shown = outboxRows(roomKey).find((row) => row.id === job.localId);
      const previews = (shown?.photos || []).filter((url) => String(url).startsWith('blob:'));
      jobs.set(job.localId, {
        files,
        previews: previews.length === files.length ? previews : files.map((file) => URL.createObjectURL(file)),
        userId: job.userId || job.peerId || hooks.userId,
        senderId: job.senderId,
        localId: job.localId,
        roomKey,
        groupId: job.groupId || '',
        createdAt: job.createdAt,
        postPhotos: hooks.postPhotos || job.postPhotos,
      });
      void deliverPhotos({
        files,
        userId: job.userId || job.peerId || hooks.userId,
        senderId: job.senderId,
        localId: job.localId,
        roomKey,
        groupId: job.groupId || '',
        createdAt: job.createdAt,
        postPhotos: hooks.postPhotos,
        ...hooks,
      });
    });
  });
};
