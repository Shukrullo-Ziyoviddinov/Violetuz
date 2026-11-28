import { faceDelta, faceShapeActive, followFace, prepareFaceWarp } from './faceShape';
import { effectsActive } from './pipeline';

const makeFace = (offsetX = 0, offsetY = 0) => {
  const points = Array.from({ length: 478 }, () => ({ x: 0.5 + offsetX, y: 0.5 + offsetY }));
  points[1] = { x: 0.5 + offsetX, y: 0.5 + offsetY };
  points[10] = { x: 0.5 + offsetX, y: 0.25 + offsetY };
  points[152] = { x: 0.5 + offsetX, y: 0.75 + offsetY };
  points[234] = { x: 0.32 + offsetX, y: 0.5 + offsetY };
  points[454] = { x: 0.68 + offsetX, y: 0.5 + offsetY };
  points[33] = { x: 0.4 + offsetX, y: 0.42 + offsetY };
  points[263] = { x: 0.6 + offsetX, y: 0.42 + offsetY };
  return points;
};

test('tracks fast movement with minimal lag while damping micro-jitter', () => {
  const base = makeFace(0, 0);
  const jitter = makeFace(0.001, 0);
  const damped = followFace(base, jitter);
  expect(damped[1].x).toBeGreaterThan(0.5);
  expect(damped[1].x).toBeLessThan(0.5006);

  const fastMove = makeFace(0.05, 0);
  const tracked = followFace(base, fastMove);
  expect(tracked[1].x).toBeGreaterThan(0.54);

  const jump = makeFace(0.15, 0);
  expect(followFace(base, jump)[1].x).toBeCloseTo(0.65, 5);
  expect(followFace(base, null)).toBeNull();
});

test('prepareFaceWarp matches faceDelta and avoids stale warp when inactive', () => {
  const face = makeFace(0, 0);
  expect(faceShapeActive({ slim: 0, jaw: 0, eye: 0, nose: 0 })).toBe(false);
  expect(faceShapeActive({ slim: 30 })).toBe(true);
  const beauty = { slim: 40, jaw: 20, eye: 25, nose: 15 };
  const solver = prepareFaceWarp(face, beauty);
  expect(solver).toBeTruthy();
  const [dx, dy] = solver(0.35, 0.52);
  expect([dx, dy]).toEqual(faceDelta(0.35, 0.52, face, beauty));
  expect(Math.abs(dx)).toBeLessThanOrEqual(0.07);
  expect(Math.abs(dy)).toBeLessThanOrEqual(0.07);
});

test('effectsActive recognizes clear and denoise alongside skin beauty effects', () => {
  expect(effectsActive({})).toBe(false);
  expect(effectsActive({ clear: 40 })).toBe(true);
  expect(effectsActive({ denoise: 25 })).toBe(true);
  expect(effectsActive({ smooth: 20 })).toBe(true);
});
