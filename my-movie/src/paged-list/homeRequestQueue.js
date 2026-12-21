const MAX_ACTIVE = 6;
let active = 0;
const pending = [];
let drainScheduled = false;

function priority(node, offset, explicitPriority) {
  if (Number.isFinite(explicitPriority)) return explicitPriority;
  if (!node?.isConnected) return 3;
  const rect = node.getBoundingClientRect();
  if (rect.bottom > 0 && rect.top < window.innerHeight) return offset === 0 ? -2 : 1;
  if (rect.bottom > 0 && rect.top < window.innerHeight + 200) return offset === 0 ? -1 : 2;
  return offset === 0 ? 2 : 3;
}

function scheduleDrain() {
  if (drainScheduled) return;
  drainScheduled = true;
  queueMicrotask(() => {
    drainScheduled = false;
    drain();
  });
}

function finishRequest() {
  active -= 1;
  drain();
}

function drain() {
  while (active < MAX_ACTIVE && pending.length) {
    pending.sort((a, b) => priority(a.node?.current, a.offset, a.priority) - priority(b.node?.current, b.offset, b.priority) || a.order - b.order);
    const task = pending.shift();
    if (task.signal?.aborted) {
      task.reject(task.signal.reason || new DOMException('Aborted', 'AbortError'));
      continue;
    }
    active += 1;
    task.signal?.removeEventListener('abort', task.cancel);
    Promise.resolve().then(task.run).then(task.resolve, task.reject).finally(finishRequest);
  }
}

let order = 0;
export function queueHomeRequest(run, { node, offset = 0, signal, priority: requestPriority } = {}) {
  if (signal?.aborted) return Promise.reject(signal.reason || new DOMException('Aborted', 'AbortError'));
  return new Promise((resolve, reject) => {
    const task = { run, node, offset, signal, priority: requestPriority, resolve, reject, order: order++ };
    task.cancel = () => {
      const index = pending.indexOf(task);
      if (index < 0) return;
      pending.splice(index, 1);
      reject(signal.reason || new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', task.cancel, { once: true });
    pending.push(task);
    scheduleDrain();
  });
}
