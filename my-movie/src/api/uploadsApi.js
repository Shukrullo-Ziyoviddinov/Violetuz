import { resolveApiBaseUrl } from './apiBase';

const API_BASE_URL = resolveApiBaseUrl();

const uploadsFetch = (path, options = {}) =>
  fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

const parseJson = async (response) => {
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok || body?.success === false) {
    const err = new Error(body?.message || 'Upload request failed');
    err.status = response.status;
    err.details = body?.details;
    throw err;
  }
  return body?.data ?? body;
};

/**
 * Ask backend for a short-lived R2 PUT URL.
 * File bytes must be uploaded with putFileToR2 — never sent to Node.
 */
export const requestPresign = async ({ folder, contentType, filename }) => {
  const res = await uploadsFetch('/uploads/presign', {
    method: 'POST',
    body: JSON.stringify({ folder, contentType, filename }),
  });
  return parseJson(res);
};

/** PUT file bytes directly to Cloudflare R2 (presigned URL). */
export const putFileToR2 = async (uploadUrl, file, headers = {}, { onProgress, signal, timeoutMs = 180000 } = {}) => new Promise((resolve, reject) => {
  const xhr = new XMLHttpRequest();
  let timer = 0;
  let timedOut = false;
  const fail = (status) => {
    window.clearTimeout(timer);
    const err = new Error('R2 ga yuklash muvaffaqiyatsiz');
    err.status = status || 0;
    reject(err);
  };
  xhr.open('PUT', uploadUrl);
  Object.entries(headers).forEach(([name, value]) => {
    if (value) xhr.setRequestHeader(name, value);
  });
  if (!headers['Content-Type'] && file.type) xhr.setRequestHeader('Content-Type', file.type);
  xhr.upload.onprogress = (event) => {
    if (!event.lengthComputable) return;
    onProgress?.(event.total ? event.loaded / event.total : 0);
  };
  xhr.onload = () => {
    window.clearTimeout(timer);
    return xhr.status >= 200 && xhr.status < 300 ? resolve() : fail(xhr.status);
  };
  xhr.onerror = () => fail(xhr.status);
  xhr.onabort = () => {
    window.clearTimeout(timer);
    const err = new Error(timedOut ? 'Yuklash vaqti tugadi' : 'Yuklash to‘xtatildi');
    err.name = timedOut ? 'TimeoutError' : 'AbortError';
    reject(err);
  };
  if (timeoutMs > 0) {
    timer = window.setTimeout(() => {
      timedOut = true;
      xhr.abort();
    }, timeoutMs);
  }
  if (signal) {
    if (signal.aborted) {
      window.clearTimeout(timer);
      const err = new Error('Yuklash to‘xtatildi');
      err.name = 'AbortError';
      reject(err);
      return;
    }
    signal.addEventListener('abort', () => xhr.abort(), { once: true });
  }
  xhr.send(file);
});

/** GET a remote file and report real download progress. */
export const downloadRemoteFile = (url, { onProgress, signal, withCredentials = false } = {}) => new Promise((resolve, reject) => {
  const xhr = new XMLHttpRequest();
  const fail = () => reject(new Error('Yuklab bo‘lmadi'));
  xhr.open('GET', url);
  xhr.withCredentials = withCredentials;
  xhr.responseType = 'blob';
  xhr.onprogress = (event) => {
    if (!event.lengthComputable || !event.total) return;
    onProgress?.(event.loaded / event.total);
  };
  xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve(xhr.response) : fail());
  xhr.onerror = fail;
  xhr.onabort = () => {
    const err = new Error('Yuklash to‘xtatildi');
    err.name = 'AbortError';
    reject(err);
  };
  if (signal) {
    if (signal.aborted) {
      const err = new Error('Yuklash to‘xtatildi');
      err.name = 'AbortError';
      reject(err);
      return;
    }
    signal.addEventListener('abort', () => xhr.abort(), { once: true });
  }
  xhr.send();
});

export const deleteUpload = async ({ key, url } = {}) => {
  const res = await uploadsFetch('/uploads/delete', {
    method: 'POST',
    body: JSON.stringify({ key, url }),
  });
  return parseJson(res);
};

/**
 * Full direct-to-R2 loop for one file.
 * @returns {{ key: string, publicUrl: string }}
 */
export const uploadFileDirectToR2 = async ({ folder, file }) => {
  const presign = await requestPresign({
    folder,
    contentType: file.type,
    filename: file.name,
  });

  const payload = presign;
  const uploadUrl = payload.uploadUrl;
  const publicUrl = payload.publicUrl;
  const key = payload.key;
  const putHeaders = payload.headers || { 'Content-Type': file.type };

  if (!uploadUrl || !publicUrl) {
    throw new Error('Presign javobi noto‘g‘ri');
  }

  await putFileToR2(uploadUrl, file, putHeaders);
  return { key, publicUrl };
};
