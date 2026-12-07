import { fetchChatThread, sendChatClips } from '../../../api/messagesApi';
import { deleteUpload } from '../../../api/uploadsApi';
import { prepareChatClip, uploadChatClip } from './chatClipUpload';
import { outboxDrop, outboxPatch, outboxPut, outboxRows } from './chatMediaOutbox';
import { loadOutboxJobs, saveOutboxJob } from './chatOutboxPersist';
import { canRetrySend } from './chatSendRetry';

const CLIP_MAX = 10;
const jobs = new Map();

const clipKey = (clips) => (Array.isArray(clips) ? clips : [])
  .map((item) => String(item?.url || '').trim())
  .filter((url) => url && !url.startsWith('blob:'))
  .join('|');

const dropJob = (localId) => {
  const job = jobs.get(localId);
  if (!job) return;
  jobs.delete(localId);
  [...(job.previews || []), ...(job.playbacks || [])].forEach((url) => {
    if (String(url).startsWith('blob:')) URL.revokeObjectURL(url);
  });
};

const clipPreview = (group, localId) => {
  const existing = jobs.get(localId);
  const playbacks = existing?.playbacks?.length === group.length
    ? existing.playbacks
    : group.map((clip) => URL.createObjectURL(clip.file));
  const previews = group.map((clip) => clip.posterUrl);
  const clips = group.map((clip, index) => ({
    url: playbacks[index],
    poster: clip.posterUrl,
    width: clip.width,
    height: clip.height,
    duration: clip.duration,
  }));
  return { playbacks, previews, clips };
};

const pendingRow = (job, clips, createdAt, extra = {}) => ({
  id: job.localId,
  senderId: job.senderId,
  recipientId: job.userId,
  groupId: job.groupId || '',
  text: '',
  clips,
  createdAt,
  status: 'sending',
  ...extra,
});

const deliverGroup = async (ctx) => {
  const {
    group,
    userId,
    senderId,
    localId,
    roomKey,
    createdAt,
    messagesRef,
    setMessages,
    upsertMessage,
    keepLocalClips,
    stashClipFiles,
    onClipSaved,
    postClips,
    attempt = 0,
  } = ctx;
  const { playbacks, previews, clips } = clipPreview(group, localId);
  const job = {
    ...jobs.get(localId),
    group,
    previews,
    playbacks,
    userId,
    senderId,
    localId,
    roomKey,
    groupId: ctx.groupId || '',
    createdAt,
    postClips,
  };
  jobs.set(localId, job);
  outboxPut(roomKey, pendingRow(job, clips, createdAt, { sendError: '' }));
  const uploaded = [];
  const files = group.map((clip) => clip.file).filter((blob) => blob instanceof Blob && blob.size);
  let handedOff = false;
  try {
    for (let index = 0; index < group.length; index += 1) {
      uploaded.push(await uploadChatClip(group[index], (ratio) => {
        const progress = Math.max(1, Math.min(99, Math.round(((index + (Number(ratio) || 0)) / group.length) * 100)));
        outboxPatch(roomKey, localId, { progress });
      }));
    }
    const key = clipKey(uploaded);
    outboxPatch(roomKey, localId, { remoteClipKey: key, remoteClips: uploaded, progress: 99 });
    handedOff = true;
    stashClipFiles?.(key, files);
    const send = postClips || ((list) => sendChatClips(userId, list));
    const saved = await send(uploaded);
    if (!saved?.id) throw new Error('Video saqlanmadi');
    let clipLocal = messagesRef.current.find((item) => item.id === saved.id)?.clipLocal;
    if (!clipLocal?.length && keepLocalClips) {
      clipLocal = await keepLocalClips(saved.id, files);
    }
    setMessages((current) => upsertMessage(current, {
      ...saved,
      clips: saved.clips?.length ? saved.clips : uploaded,
      ...(clipLocal?.length ? { clipLocal } : {}),
    }));
    onClipSaved?.(localId, saved.id);
    outboxDrop(roomKey, localId);
    window.requestAnimationFrame(() => dropJob(localId));
  } catch (err) {
    const key = clipKey(uploaded);
    const savedAlready = key && messagesRef.current.some((item) => clipKey(item.clips) === key);
    if (savedAlready) {
      const saved = messagesRef.current.find((item) => clipKey(item.clips) === key);
      if (saved?.id && files?.length && keepLocalClips && !saved.clipLocal?.length) {
        const clipLocal = await keepLocalClips(saved.id, files);
        if (clipLocal?.length) {
          setMessages((current) => upsertMessage(current, { ...saved, clipLocal }));
        }
      }
      outboxDrop(roomKey, localId);
      window.requestAnimationFrame(() => dropJob(localId));
      return;
    }
    if (attempt < 5 && canRetrySend(err)) {
      outboxPatch(roomKey, localId, { status: 'sending', sendError: '', progress: Math.max(1, Number(outboxRows(roomKey).find((row) => row.id === localId)?.progress) || 1) });
      window.setTimeout(() => {
        void deliverGroup({ ...ctx, attempt: attempt + 1 });
      }, 1200 * (attempt + 1));
      return;
    }
    const rejected = !handedOff || (err?.status >= 400 && err.status < 500 && err.status !== 401 && err.status !== 403);
    if (rejected || !key) {
      uploaded.forEach((clip) => {
        deleteUpload({ url: clip.url }).catch(() => {});
        deleteUpload({ url: clip.poster }).catch(() => {});
      });
    }
    outboxPatch(roomKey, localId, {
      status: 'failed',
      sendError: err?.message || '',
      progress: undefined,
      ...(rejected || !key ? { remoteClipKey: '', remoteClips: undefined } : { remoteClipKey: key, remoteClips: uploaded }),
    });
  }
};

export const deliverChatClips = async ({
  files,
  userId,
  senderId,
  roomKey,
  groupId = '',
  messagesRef,
  setMessages,
  upsertMessage,
  nextId,
  keepLocalClips,
  stashClipFiles,
  onClipSaved,
  postClips,
}) => {
  const picked = Array.from(files || []).filter(Boolean).slice(0, CLIP_MAX);
  if (!picked.length || !userId || !senderId || !roomKey) return;
  const prepared = [];
  for (const file of picked) {
    try {
      prepared.push(await prepareChatClip(file));
    } catch {
      /* O‘qilmagan video tashlab yuboriladi. */
    }
  }
  if (!prepared.length) return;
  const wide = prepared.filter((clip) => clip.wide);
  const tall = prepared.filter((clip) => !clip.wide);
  const bunches = [tall, wide].filter((bunch) => bunch.length);
  let stamp = Date.now();
  const tasks = [];
  for (const bunch of bunches) {
    const createdAt = new Date(stamp).toISOString();
    stamp += 1;
    const localId = nextId();
    const preview = clipPreview(bunch, localId);
    jobs.set(localId, {
      group: bunch,
      previews: preview.previews,
      playbacks: preview.playbacks,
      userId,
      senderId,
      localId,
      roomKey,
      groupId,
      createdAt,
      postClips,
    });
    const row = pendingRow(jobs.get(localId), preview.clips, createdAt);
    outboxPut(roomKey, row);
    await saveOutboxJob({
      kind: 'clips',
      roomKey,
      localId,
      senderId,
      userId,
      peerId: userId,
      groupId,
      createdAt,
      clips: bunch.map((clip) => ({
        file: clip.file,
        posterBlob: clip.posterBlob,
        contentType: clip.contentType,
        ext: clip.ext,
        width: clip.width,
        height: clip.height,
        duration: clip.duration,
        wide: clip.wide === true,
      })),
    });
    tasks.push({ group: bunch, localId, createdAt });
  }
  for (const task of tasks) {
    await deliverGroup({
      group: task.group,
      userId,
      senderId,
      localId: task.localId,
      roomKey,
      groupId,
      createdAt: task.createdAt,
      messagesRef,
      setMessages,
      upsertMessage,
      keepLocalClips,
      stashClipFiles,
      onClipSaved,
      postClips,
    });
  }
};

export const retryChatClip = (localId, hooks) => {
  const job = jobs.get(localId);
  if (!job || !hooks) return false;
  const roomKey = job.roomKey;
  const row = outboxRows(roomKey).find((item) => item.id === localId)
    || hooks.pendingRef?.current?.find((item) => item.id === localId);
  if (row?.status !== 'failed') return false;
  const key = String(row.remoteClipKey || '');
  if (key && hooks.messagesRef.current.some((item) => savedClipKey(item) === key)) {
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
          : ((await fetchChatThread(job.userId))?.messages || []).find((item) => savedClipKey(item) === key);
        if (found?.id) {
          const files = (job.group || []).map((clip) => clip.file).filter((blob) => blob instanceof Blob && blob.size);
          hooks.stashClipFiles?.(savedClipKey(found), files);
          let clipLocal = found.clipLocal;
          if (!clipLocal?.length && hooks.keepLocalClips) {
            clipLocal = await hooks.keepLocalClips(found.id, files);
          }
          hooks.setMessages((current) => hooks.upsertMessage(current, {
            ...found,
            ...(clipLocal?.length ? { clipLocal } : {}),
          }));
          outboxDrop(roomKey, localId);
          window.requestAnimationFrame(() => dropJob(localId));
          return;
        }
      } catch {
        /* Tarmoq javob bermasa, video qayta yuklanadi. */
      }
    }
    await deliverGroup({
      group: job.group,
      userId: job.userId,
      senderId: job.senderId,
      localId,
      roomKey,
      groupId: job.groupId,
      createdAt: job.createdAt,
      postClips: job.postClips,
      ...hooks,
    });
  })();
  return true;
};

export const savedClipKey = (row) => clipKey(row?.clips);

export const resumeClipJobs = (roomKey, hooks) => {
  void loadOutboxJobs(roomKey).then((list) => {
    (list || []).forEach((job) => {
      if (job?.kind !== 'clips' || job.localId == null || jobs.has(job.localId)) return;
      const group = (job.clips || []).map((clip) => ({
        file: clip.file,
        posterBlob: clip.posterBlob,
        posterUrl: clip.posterBlob instanceof Blob ? URL.createObjectURL(clip.posterBlob) : '',
        contentType: clip.contentType,
        ext: clip.ext,
        width: clip.width,
        height: clip.height,
        duration: clip.duration,
        wide: clip.wide === true,
      })).filter((clip) => clip.file instanceof Blob && clip.file.size);
      if (!group.length) return;
      const shown = outboxRows(roomKey).find((row) => row.id === job.localId);
      const playbacks = (shown?.clips || []).map((clip) => clip.url).filter((url) => String(url).startsWith('blob:'));
      jobs.set(job.localId, {
        group,
        previews: group.map((clip) => clip.posterUrl),
        playbacks: playbacks.length === group.length ? playbacks : group.map((clip) => URL.createObjectURL(clip.file)),
        userId: job.userId || job.peerId || hooks.userId,
        senderId: job.senderId,
        localId: job.localId,
        roomKey,
        groupId: job.groupId || '',
        createdAt: job.createdAt,
        postClips: hooks.postClips || job.postClips,
      });
      void deliverGroup({
        group,
        userId: job.userId || job.peerId || hooks.userId,
        senderId: job.senderId,
        localId: job.localId,
        roomKey,
        groupId: job.groupId || '',
        createdAt: job.createdAt,
        postClips: hooks.postClips,
        ...hooks,
      });
    });
  });
};
