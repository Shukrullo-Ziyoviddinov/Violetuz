import { fetchChatThread, sendChatClips } from '../../../api/messagesApi';
import { deleteUpload } from '../../../api/uploadsApi';
import { prepareChatClip, uploadChatClip } from './chatClipUpload';

const CLIP_MAX = 10;
const jobs = new Map();

const clipKey = (clips) => (Array.isArray(clips) ? clips : [])
  .map((item) => String(item?.url || '').trim())
  .filter((url) => url && !url.startsWith('blob:'))
  .join('|');

const remember = (setPending, pendingRef, localId, patch) => {
  const apply = (current) => current.map((row) => (row.id === localId ? { ...row, ...patch } : row));
  pendingRef.current = apply(pendingRef.current);
  setPending((current) => {
    const next = apply(current);
    pendingRef.current = next;
    return next;
  });
};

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

const deliverGroup = async ({
  group,
  userId,
  senderId,
  localId,
  setPending,
  pendingRef,
  messagesRef,
  setMessages,
  upsertMessage,
  keepLocalClips,
  stashClipFiles,
  onClipSaved,
}) => {
  const { playbacks, previews, clips } = clipPreview(group, localId);
  jobs.set(localId, { group, previews, playbacks, userId, senderId });
  if (pendingRef.current.some((item) => item.id === localId)) {
    remember(setPending, pendingRef, localId, { status: 'sending', sendError: '', clips });
  }
  const uploaded = [];
  const files = group.map((clip) => clip.file).filter((blob) => blob instanceof Blob && blob.size);
  let handedOff = false;
  try {
    for (const clip of group) {
      uploaded.push(await uploadChatClip(clip));
    }
    const key = clipKey(uploaded);
    remember(setPending, pendingRef, localId, { remoteClipKey: key, remoteClips: uploaded });
    handedOff = true;
    stashClipFiles?.(key, files);
    const saved = await sendChatClips(userId, uploaded);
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
    setPending((current) => {
      const left = current.filter((item) => item.id !== localId);
      pendingRef.current = left;
      return left;
    });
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
      setPending((current) => {
        const left = current.filter((item) => item.id !== localId);
        pendingRef.current = left;
        return left;
      });
      window.requestAnimationFrame(() => dropJob(localId));
      return;
    }
    const rejected = !handedOff || (err?.status >= 400 && err.status < 500);
    if (rejected || !key) {
      uploaded.forEach((clip) => {
        deleteUpload({ url: clip.url }).catch(() => {});
        deleteUpload({ url: clip.poster }).catch(() => {});
      });
    }
    remember(setPending, pendingRef, localId, {
      status: 'failed',
      sendError: err?.message || '',
      ...(rejected || !key ? { remoteClipKey: '', remoteClips: undefined } : { remoteClipKey: key, remoteClips: uploaded }),
    });
  }
};

export const deliverChatClips = async ({
  files,
  userId,
  senderId,
  setPending,
  pendingRef,
  messagesRef,
  setMessages,
  upsertMessage,
  nextId,
  keepLocalClips,
  stashClipFiles,
  onClipSaved,
}) => {
  const picked = Array.from(files || []).filter(Boolean).slice(0, CLIP_MAX);
  if (!picked.length || !userId || !senderId) return;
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
  const groups = [tall, wide].filter((group) => group.length);
  let stamp = Date.now();
  const tasks = groups.map((group) => {
    const createdAt = new Date(stamp).toISOString();
    stamp += 1;
    const localId = nextId();
    const preview = clipPreview(group, localId);
    jobs.set(localId, { group, previews: preview.previews, playbacks: preview.playbacks, userId, senderId });
    return {
      group,
      localId,
      createdAt,
      row: {
        id: localId,
        senderId,
        recipientId: userId,
        text: '',
        clips: preview.clips,
        createdAt,
        status: 'sending',
      },
    };
  });
  const rows = tasks.map((task) => task.row);
  const known = new Set(rows.map((row) => row.id));
  pendingRef.current = [
    ...pendingRef.current.filter((row) => !known.has(row.id)),
    ...rows,
  ];
  setPending((current) => {
    const next = [
      ...current.filter((row) => !known.has(row.id)),
      ...rows,
    ];
    pendingRef.current = next;
    return next;
  });
  for (const task of tasks) {
    await deliverGroup({
      group: task.group,
      userId,
      senderId,
      localId: task.localId,
      createdAt: task.createdAt,
      setPending,
      pendingRef,
      messagesRef,
      setMessages,
      upsertMessage,
      keepLocalClips,
      stashClipFiles,
      onClipSaved,
    });
  }
};

const dropPending = (setPending, pendingRef, localId) => {
  setPending((current) => {
    const left = current.filter((item) => item.id !== localId);
    pendingRef.current = left;
    return left;
  });
  window.requestAnimationFrame(() => dropJob(localId));
};

export const retryChatClip = (localId, hooks) => {
  const job = jobs.get(localId);
  if (!job || !hooks) return false;
  const row = hooks.pendingRef.current.find((item) => item.id === localId);
  if (row?.status !== 'failed') return false;
  const key = String(row.remoteClipKey || '');
  if (key && hooks.messagesRef.current.some((item) => savedClipKey(item) === key)) {
    dropPending(hooks.setPending, hooks.pendingRef, localId);
    return true;
  }
  remember(hooks.setPending, hooks.pendingRef, localId, { status: 'sending', sendError: '' });
  void (async () => {
    if (key) {
      try {
        const data = await fetchChatThread(job.userId);
        const found = (Array.isArray(data?.messages) ? data.messages : [])
          .find((item) => savedClipKey(item) === key);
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
          dropPending(hooks.setPending, hooks.pendingRef, localId);
          return;
        }
      } catch {
        /* Tarmoq javob bermasa, video qayta yuklanadi. */
      }
    }
    if (hooks.pendingRef.current.find((item) => item.id === localId)?.status !== 'sending') return;
    await deliverGroup({
      group: job.group,
      userId: job.userId,
      senderId: job.senderId,
      localId,
      ...hooks,
    });
  })();
  return true;
};

export const savedClipKey = (row) => clipKey(row?.clips);
