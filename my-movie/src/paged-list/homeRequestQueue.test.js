import { queueHomeRequest } from './homeRequestQueue';

const node = (top) => ({ current: {
  isConnected: true,
  getBoundingClientRect: () => ({ top, bottom: top + 100 }),
} });

test('limits concurrent requests and prefers visible initial pages', async () => {
  const releases = [];
  const started = [];
  const start = (name) => () => {
    started.push(name);
    return new Promise((resolve) => releases.push(resolve));
  };
  const running = ['a', 'b', 'c'].map((name) => queueHomeRequest(start(name), { node: node(10) }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  const background = queueHomeRequest(start('background'), { node: node(100000), offset: 4 });
  const foreground = queueHomeRequest(start('foreground'), { node: node(10) });
  expect(started).toEqual(['a', 'b', 'c']);
  releases.shift()();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(started[3]).toBe('foreground');
  releases.shift()();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(started[4]).toBe('background');
  releases.forEach((release) => release());
  await Promise.all([...running, foreground, background]);
});

test('first-screen banner metadata wins the next slot over a queued shelf', async () => {
  const releases = [];
  const started = [];
  const start = (name) => () => {
    started.push(name);
    return new Promise((resolve) => releases.push(resolve));
  };
  const running = ['a', 'b', 'c'].map((name) => queueHomeRequest(start(name), { priority: 0 }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  const shelf = queueHomeRequest(start('shelf'), { node: node(10) });
  const banner = queueHomeRequest(start('banner'), { priority: -3 });
  releases.shift()();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(started[3]).toBe('banner');
  releases.shift()();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(started[4]).toBe('shelf');
  releases.forEach((release) => release());
  await Promise.all([...running, shelf, banner]);
});

test('leaving Home removes a waiting request before it reaches the server', async () => {
  const releases = [];
  const started = [];
  const run = (name) => () => {
    started.push(name);
    return new Promise((resolve) => releases.push(resolve));
  };
  const running = ['a', 'b', 'c'].map((name) => queueHomeRequest(run(name)));
  await new Promise((resolve) => setTimeout(resolve, 0));
  const controller = new AbortController();
  const waiting = queueHomeRequest(run('cancelled'), { signal: controller.signal });
  controller.abort();
  await expect(waiting).rejects.toMatchObject({ name: 'AbortError' });
  releases.forEach((release) => release());
  await Promise.all(running);
  expect(started).toEqual(['a', 'b', 'c']);
});

test('sorts first-render requests before starting them', async () => {
  const started = [];
  const run = (name) => () => {
    started.push(name);
    return Promise.resolve();
  };
  const requests = [
    queueHomeRequest(run('studio'), { priority: -1 }),
    queueHomeRequest(run('layout'), { priority: -3 }),
    queueHomeRequest(run('visible row'), { node: node(10) }),
    queueHomeRequest(run('categories'), { priority: -4 }),
    queueHomeRequest(run('banner'), { priority: -5 }),
  ];
  await Promise.all(requests);
  expect(started).toEqual(['banner', 'categories', 'layout', 'visible row', 'studio']);
});
