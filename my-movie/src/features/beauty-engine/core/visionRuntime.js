import { BEAUTY_WASM_PATH } from '../config/localAssets.js';

export const GPU_WAIT_MS = 2500;

let runtimePromise = null;

export function visionRuntime() {
  if (!runtimePromise) {
    runtimePromise = import('@mediapipe/tasks-vision').then(async (vision) => {
      const fileset = await vision.FilesetResolver.forVisionTasks(BEAUTY_WASM_PATH);
      return { vision, fileset };
    }).catch((error) => {
      runtimePromise = null;
      throw error;
    });
  }
  return runtimePromise;
}

export function prefersCpuDelegate(agent = '') {
  return /Android|iPhone|iPad|iPod/i.test(agent);
}

export function settleDelegate(start, agent, waitMs = GPU_WAIT_MS) {
  if (prefersCpuDelegate(agent)) return Promise.resolve().then(() => start('CPU'));
  let used = false;
  const gpu = Promise.resolve()
    .then(() => start('GPU'))
    .then((task) => {
      if (used) {
        try {
          task?.close?.();
        } catch {
          // kechikkan model yopiladi
        }
        return null;
      }
      used = true;
      return task;
    })
    .catch(() => null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), waitMs);
    gpu.then((task) => {
      if (!task) return;
      clearTimeout(timer);
      resolve(task);
    });
  }).then((winner) => {
    if (winner) return winner;
    used = true;
    return start('CPU');
  });
}
