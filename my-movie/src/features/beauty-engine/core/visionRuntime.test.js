import { prefersCpuDelegate, settleDelegate } from './visionRuntime';

test('a phone starts on the cpu delegate', async () => {
  const calls = [];
  const task = await settleDelegate((delegate) => {
    calls.push(delegate);
    return { delegate };
  }, 'Mozilla/5.0 (Linux; Android 14; Pixel 8)');
  expect(prefersCpuDelegate('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)')).toBe(true);
  expect(calls).toEqual(['CPU']);
  expect(task.delegate).toBe('CPU');
});

test('a desktop keeps a gpu model that is ready', async () => {
  const task = await settleDelegate(
    (delegate) => ({ delegate }),
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
  );
  expect(task.delegate).toBe('GPU');
});

test('a quiet gpu model is closed and the cpu model is used', async () => {
  const late = { close: jest.fn() };
  let release = () => {};
  const pending = new Promise((resolve) => {
    release = () => resolve(late);
  });
  const task = await settleDelegate((delegate) => (
    delegate === 'GPU' ? pending : { delegate }
  ), 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 30);
  expect(task.delegate).toBe('CPU');
  release();
  await pending;
  await Promise.resolve();
  expect(late.close).toHaveBeenCalled();
});
