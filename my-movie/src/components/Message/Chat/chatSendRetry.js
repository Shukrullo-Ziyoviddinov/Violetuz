export const waitMs = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

export const isAbortErr = (err) => err?.name === 'AbortError';

export const canRetrySend = (err) => {
  if (!err || isAbortErr(err)) return false;
  const status = Number(err.status) || 0;
  if (status >= 400 && status < 500 && status !== 401 && status !== 403 && status !== 408 && status !== 429) return false;
  return true;
};

export const retrySend = async (run, { tries = 4, signal } = {}) => {
  let last;
  for (let i = 0; i < tries; i += 1) {
    if (signal?.aborted) {
      const err = new Error('Yuklash to‘xtatildi');
      err.name = 'AbortError';
      throw err;
    }
    try {
      return await run();
    } catch (err) {
      last = err;
      if (!canRetrySend(err) || i === tries - 1) throw err;
      await waitMs(700 * (i + 1));
    }
  }
  throw last;
};

export const fileFromBlob = async (blob, name, type) => {
  const raw = blob instanceof Blob ? blob : new Blob([]);
  const buffer = await raw.arrayBuffer();
  return new File([buffer], name || 'chat.bin', { type: type || raw.type || 'application/octet-stream' });
};
