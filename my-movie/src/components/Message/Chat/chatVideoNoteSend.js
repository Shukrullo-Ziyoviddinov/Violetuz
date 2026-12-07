import { requestPresign, putFileToR2, deleteUpload } from '../../../api/uploadsApi';
import { captureChatPoster, saveChatVideoFile, saveChatVideoStill } from './chatVideoFile';
import { outboxDrop, outboxPatch, outboxPut, outboxRows } from './chatMediaOutbox';
import { loadOutboxJobs, patchOutboxJob, saveOutboxJob } from './chatOutboxPersist';
import { canRetrySend, fileFromBlob, retrySend } from './chatSendRetry';

const uploads = new Map();
const running = new Set();

export const videoNoteUploads = uploads;

export const cancelVideoNoteSend = (roomKey, localId) => {
  const job = uploads.get(localId);
  if (!job || job.saving) return;
  job.controller.abort();
  if (job.preview) URL.revokeObjectURL(job.preview);
  if (job.publicUrl) deleteUpload({ url: job.publicUrl }).catch(() => {});
  if (job.posterUrl) deleteUpload({ url: job.posterUrl }).catch(() => {});
  uploads.delete(localId);
  running.delete(localId);
  outboxDrop(roomKey, localId);
};

export const runVideoNoteSend = async ({
  blob,
  contentType,
  ext,
  start,
  duration,
  viewOnce,
  localId,
  roomKey,
  senderId,
  peerId = '',
  groupId = '',
  createdAt,
  publicUrl = '',
  uploaded = false,
  postVideo,
  onSaved,
  attempt = 0,
}) => {
  if (!blob || !localId || !roomKey || running.has(localId)) return;
  running.add(localId);
  const type = contentType || 'video/webm';
  const fileExt = ext || (type === 'video/mp4' ? 'mp4' : type === 'video/quicktime' ? 'mov' : 'webm');
  let file;
  try {
    file = await fileFromBlob(blob, `chat.${fileExt}`, type);
  } catch {
    running.delete(localId);
    return;
  }
  const shown = outboxRows(roomKey).find((row) => row.id === localId);
  const preview = String(shown?.video?.url || '').startsWith('blob:')
    ? shown.video.url
    : URL.createObjectURL(blob);
  const controller = new AbortController();
  uploads.set(localId, {
    controller,
    preview,
    publicUrl: publicUrl || '',
    posterUrl: '',
    uploaded: uploaded === true,
  });
  const row = {
    id: localId,
    senderId,
    recipientId: peerId,
    groupId,
    text: '',
    createdAt: createdAt || new Date().toISOString(),
    video: { url: preview, duration, viewOnce, start },
    uploading: true,
    progress: uploaded ? 99 : 0,
    status: 'sending',
  };
  outboxPut(roomKey, row);
  await saveOutboxJob({
    kind: 'note',
    roomKey,
    localId,
    senderId,
    peerId,
    groupId,
    createdAt: row.createdAt,
    blob,
    contentType: type,
    ext: fileExt,
    start,
    duration,
    viewOnce,
    publicUrl: publicUrl || '',
    uploaded: uploaded === true,
  });
  const aborted = () => !uploads.has(localId) || controller.signal.aborted;
  const release = () => {
    running.delete(localId);
  };
  if (aborted()) {
    release();
    return;
  }
  try {
    const live = uploads.get(localId);
    if (!live) {
      release();
      return;
    }
    let remote = publicUrl;
    if (!(uploaded && remote && attempt > 0)) {
      await retrySend(async () => {
        const presign = await requestPresign({
          folder: 'chatVideos',
          contentType: type,
          filename: `chat.${fileExt}`,
        });
        if (aborted()) {
          const err = new Error('Yuklash to‘xtatildi');
          err.name = 'AbortError';
          throw err;
        }
        live.publicUrl = presign.publicUrl;
        remote = presign.publicUrl;
        outboxPatch(roomKey, localId, { remoteUrl: remote, status: 'sending', uploading: true, failed: false });
        void patchOutboxJob(roomKey, localId, { publicUrl: remote, uploaded: false });
        await putFileToR2(presign.uploadUrl, file, presign.headers || { 'Content-Type': type }, {
          signal: controller.signal,
          onProgress: (ratio) => {
            outboxPatch(roomKey, localId, { progress: Math.min(99, Math.round((Number(ratio) || 0) * 100)) });
          },
        });
      }, { signal: controller.signal });
      if (aborted()) {
        release();
        return;
      }
      live.uploaded = true;
      void patchOutboxJob(roomKey, localId, { uploaded: true, publicUrl: remote });
    }
    outboxPatch(roomKey, localId, { progress: 100 });
    let poster = '';
    const posterBlob = await captureChatPoster(blob, start);
    if (posterBlob && !controller.signal.aborted && uploads.has(localId)) {
      try {
        const shot = new File([posterBlob], 'chat.jpg', { type: 'image/jpeg' });
        const signed = await requestPresign({
          folder: 'chatVideos',
          contentType: 'image/jpeg',
          filename: 'chat.jpg',
        });
        await putFileToR2(signed.uploadUrl, shot, signed.headers || { 'Content-Type': 'image/jpeg' }, {
          signal: controller.signal,
        });
        poster = signed.publicUrl;
        live.posterUrl = poster;
      } catch (err) {
        if (err?.name === 'AbortError' || controller.signal.aborted) throw err;
        poster = '';
      }
    }
    if (aborted()) {
      release();
      return;
    }
    live.saving = true;
    const saved = await retrySend(() => postVideo({
      url: remote,
      duration,
      start,
      viewOnce,
      ...(poster ? { poster } : {}),
    }), { signal: controller.signal });
    if (!saved?.id) throw new Error('Video saqlanmadi');
    saveChatVideoFile(saved.id, blob);
    if (posterBlob?.size) saveChatVideoStill(saved.id, posterBlob);
    uploads.delete(localId);
    running.delete(localId);
    outboxDrop(roomKey, localId);
    onSaved?.({
      saved,
      preview,
      blob,
      posterBlob,
      remote,
      duration,
      start,
      viewOnce,
      poster,
      localId,
    });
  } catch (err) {
    const job = uploads.get(localId);
    if (err?.name === 'AbortError' || controller.signal.aborted) {
      release();
      return;
    }
    if (job) job.saving = false;
    running.delete(localId);
    if (attempt < 5 && canRetrySend(err)) {
      outboxPatch(roomKey, localId, { uploading: true, failed: false, status: 'sending', sendError: '' });
      window.setTimeout(() => {
        void runVideoNoteSend({
          blob,
          contentType: type,
          ext: fileExt,
          start,
          duration,
          viewOnce,
          localId,
          roomKey,
          senderId,
          peerId,
          groupId,
          createdAt: row.createdAt,
          publicUrl: job?.publicUrl || publicUrl || '',
          uploaded: job?.uploaded === true,
          postVideo,
          onSaved,
          attempt: attempt + 1,
        });
      }, 1200 * (attempt + 1));
      return;
    }
    outboxPatch(roomKey, localId, { uploading: false, failed: true, status: 'failed', sendError: err?.message || '' });
  }
};

export const resumeVideoNotes = (roomKey, ctx) => {
  void loadOutboxJobs(roomKey).then((list) => {
    (list || []).forEach((job) => {
      if (job?.kind !== 'note' || job.localId == null || !(job.blob instanceof Blob)) return;
      void runVideoNoteSend({
        blob: job.blob,
        contentType: job.contentType,
        ext: job.ext,
        start: job.start,
        duration: job.duration,
        viewOnce: job.viewOnce === true,
        localId: job.localId,
        roomKey,
        senderId: job.senderId,
        peerId: job.peerId || '',
        groupId: job.groupId || '',
        createdAt: job.createdAt,
        publicUrl: job.publicUrl || '',
        uploaded: job.uploaded === true,
        postVideo: ctx.postVideo,
        onSaved: ctx.onSaved,
      });
    });
  });
};
