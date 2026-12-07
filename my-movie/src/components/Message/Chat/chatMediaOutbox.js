import { deleteOutboxJob, loadOutboxJobs } from './chatOutboxPersist';

const rooms = new Map();

const rowFromJob = (job) => {
  if (job?.kind === 'note' && job.blob instanceof Blob && job.blob.size) {
    const preview = URL.createObjectURL(job.blob);
    return {
      id: job.localId,
      senderId: job.senderId,
      recipientId: job.peerId || '',
      groupId: job.groupId || '',
      text: '',
      createdAt: job.createdAt || new Date().toISOString(),
      video: {
        url: preview,
        duration: job.duration,
        viewOnce: job.viewOnce === true,
        start: job.start,
      },
      uploading: true,
      progress: job.uploaded ? 99 : 0,
      status: 'sending',
    };
  }
  if (job?.kind === 'photos' && Array.isArray(job.files) && job.files.length) {
    const photos = job.files
      .filter((file) => file instanceof Blob && file.size)
      .map((file) => URL.createObjectURL(file));
    if (!photos.length) return null;
    return {
      id: job.localId,
      senderId: job.senderId,
      recipientId: job.peerId || job.userId || '',
      groupId: job.groupId || '',
      text: '',
      photos,
      photoLocal: photos,
      createdAt: job.createdAt || new Date().toISOString(),
      status: 'sending',
      progress: 0,
    };
  }
  if (job?.kind === 'clips' && Array.isArray(job.clips) && job.clips.length) {
    const clips = job.clips.map((clip) => ({
      url: clip.file instanceof Blob ? URL.createObjectURL(clip.file) : '',
      poster: clip.posterBlob instanceof Blob ? URL.createObjectURL(clip.posterBlob) : '',
      width: clip.width,
      height: clip.height,
      duration: clip.duration,
    }));
    return {
      id: job.localId,
      senderId: job.senderId,
      recipientId: job.peerId || job.userId || '',
      groupId: job.groupId || '',
      text: '',
      clips,
      createdAt: job.createdAt || new Date().toISOString(),
      status: 'sending',
      progress: 0,
    };
  }
  return null;
};

const roomOf = (key) => {
  const id = String(key || '').trim();
  if (!id) return null;
  if (!rooms.has(id)) rooms.set(id, { api: null, rows: new Map() });
  return rooms.get(id);
};

export const chatOutboxKey = (peerId) => `chat:${String(peerId || '').trim().toLowerCase()}`;

export const groupOutboxKey = (groupId) => `group:${String(groupId || '').trim().toLowerCase()}`;

export const outboxRows = (key) => {
  const room = roomOf(key);
  return room ? [...room.rows.values()] : [];
};

export const bindMediaRoom = (key, api) => {
  const room = roomOf(key);
  if (!room) return () => {};
  room.api = api;
  const rows = [...room.rows.values()];
  if (rows.length) api?.restore?.(rows);
  void loadOutboxJobs(key).then((list) => {
    const active = roomOf(key);
    if (!active || active.api !== api) return;
    (list || []).forEach((job) => {
      if (!job?.localId || active.rows.has(job.localId)) return;
      const row = rowFromJob(job);
      if (!row) return;
      active.rows.set(row.id, row);
      active.api?.put?.(row);
    });
  });
  return () => {
    if (room.api === api) room.api = null;
  };
};

export const outboxPut = (key, row) => {
  const room = roomOf(key);
  if (!room || !row?.id) return;
  room.rows.set(row.id, row);
  room.api?.put?.(row);
};

export const outboxPatch = (key, id, patch) => {
  const room = roomOf(key);
  if (!room || !id) return;
  const prev = room.rows.get(id);
  if (!prev) return;
  const next = { ...prev, ...patch };
  room.rows.set(id, next);
  room.api?.put?.(next);
};

export const outboxDrop = (key, id) => {
  const room = roomOf(key);
  if (!room || !id) return;
  room.rows.delete(id);
  room.api?.drop?.(id);
  void deleteOutboxJob(key, id);
};
