const DB_NAME = 'violet-media-outbox';
const STORE = 'jobs';

let dbWait = null;

const openDb = () => {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB yo‘q'));
  }
  if (dbWait) return dbWait;
  dbWait = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbWait = null;
      reject(request.error);
    };
  });
  return dbWait;
};

const jobKey = (roomKey, id) => `${String(roomKey || '').trim()}::${String(id || '').trim()}`;

export const saveOutboxJob = async (job) => {
  if (!job?.roomKey || !job?.localId) return;
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(job, jobKey(job.roomKey, job.localId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    /* Navbat saqlanmasa, refreshda yo‘qoladi. */
  }
};

export const patchOutboxJob = async (roomKey, id, patch) => {
  const key = jobKey(roomKey, id);
  if (!roomKey || !id) return;
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      const read = store.get(key);
      read.onsuccess = () => {
        const current = read.result;
        if (!current) return;
        store.put({ ...current, ...patch }, key);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    /* */
  }
};

export const deleteOutboxJob = async (roomKey, id) => {
  if (!roomKey || !id) return;
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(jobKey(roomKey, id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    /* */
  }
};

export const loadOutboxJobs = async (roomKey) => {
  const prefix = `${String(roomKey || '').trim()}::`;
  if (prefix === '::') return [];
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const request = tx.objectStore(STORE).getAll();
      request.onsuccess = () => {
        const list = Array.isArray(request.result) ? request.result : [];
        resolve(list.filter((job) => String(job?.roomKey || '') === String(roomKey)));
      };
      request.onerror = () => reject(request.error);
    });
  } catch {
    return [];
  }
};
