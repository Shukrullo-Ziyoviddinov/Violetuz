const CHEEKS = [234, 93, 132, 58, 172, 136, 454, 323, 361, 288, 397, 365];
const JAW = [172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397];
const NOSE = [98, 97, 2, 326, 327, 358, 279, 49, 48, 4, 5, 195];
const LEFT_EYE = [33, 133, 159, 145];
const RIGHT_EYE = [263, 362, 386, 374];
const LEFT_IRIS = 468;
const RIGHT_IRIS = 473;
const MOTION_ANCHORS = [1, 10, 152, 234, 454, 33, 263];

const unit = (value) => Math.min(1, Math.max(0, Number(value) || 0) / 100);
const clamp = (value) => Math.min(0.07, Math.max(-0.07, value));

export function faceShapeActive(beauty) {
  if (!beauty) return false;
  return unit(beauty.slim) > 0 || unit(beauty.jaw) > 0 || unit(beauty.eye) > 0 || unit(beauty.nose) > 0;
}

const average = (face, indices) => {
  let x = 0;
  let y = 0;
  let count = 0;
  indices.forEach((index) => {
    const point = face[index];
    if (!point) return;
    x += point.x;
    y += point.y;
    count += 1;
  });
  return count ? { x: x / count, y: y / count } : null;
};

/**
 * Pre-extracts active warp control points once per frame so mesh evaluation avoids repeated lookups.
 */
export function prepareFaceWarp(face, beauty) {
  if (!face || face.length < 300) return null;
  const slim = unit(beauty?.slim);
  const jaw = unit(beauty?.jaw);
  const eye = unit(beauty?.eye);
  const nose = unit(beauty?.nose);
  if (slim + jaw + eye + nose === 0) return null;

  const left = face[234];
  const right = face[454];
  const brow = face[10];
  const chin = face[152];
  const mid = face[1];
  if (!left || !right || !brow || !chin || !mid) return null;

  const centerX = (left.x + right.x) * 0.5;
  const centerY = (brow.y + chin.y) * 0.5;
  const faceW = Math.max(0.08, Math.abs(right.x - left.x));
  const faceH = Math.max(0.08, Math.abs(chin.y - brow.y));
  const invFaceW = 1 / faceW;
  const invFaceH = 1 / faceH;
  const sigma = faceW * 0.2;

  const pulls = [];
  const pushPulls = (indices, invReachSq, calcShift) => {
    for (let i = 0; i < indices.length; i += 1) {
      const point = face[indices[i]];
      if (!point) continue;
      const [sx, sy] = calcShift(point);
      pulls.push(point.x, point.y, sx, sy, invReachSq);
    }
  };

  if (slim > 0) pushPulls(CHEEKS, 1 / (sigma * sigma), (p) => [(p.x - centerX) * slim * 0.28, 0]);
  if (jaw > 0) pushPulls(JAW, 1 / (sigma * 0.85 * sigma * 0.85), (p) => [(p.x - centerX) * jaw * 0.16, jaw * 0.025]);
  if (nose > 0) pushPulls(NOSE, 1 / (faceW * 0.07 * faceW * 0.07), (p) => [(p.x - mid.x) * nose * 0.4, 0]);

  const eyes = eye > 0
    ? [face[LEFT_IRIS] || average(face, LEFT_EYE), face[RIGHT_IRIS] || average(face, RIGHT_EYE)].filter(Boolean)
    : [];
  const eyeRadius = faceW * 0.13;
  const eyeScale = eye * 0.42;

  return (u, v) => {
    const nx = (u - centerX) * invFaceW;
    const ny = (v - centerY) * invFaceH;
    const inside = nx * nx + ny * ny;
    if (inside > 1.15) return [0, 0];

    let dx = 0;
    let dy = 0;
    let weight = 0;
    for (let i = 0; i < pulls.length; i += 5) {
      const du = u - pulls[i];
      const dv = v - pulls[i + 1];
      const distSq = du * du + dv * dv;
      const expArg = distSq * pulls[i + 4];
      if (expArg > 7) continue;
      const pull = Math.exp(-expArg);
      dx += pulls[i + 2] * pull;
      dy += pulls[i + 3] * pull;
      weight += pull;
    }
    if (weight > 0) {
      dx /= weight;
      dy /= weight;
    }

    for (let i = 0; i < eyes.length; i += 1) {
      const center = eyes[i];
      const du = u - center.x;
      const dv = v - center.y;
      const dist = Math.hypot(du, dv);
      if (dist > 0 && dist <= eyeRadius) {
        const falloff = (1 - dist / eyeRadius) * eyeScale;
        dx -= du * falloff;
        dy -= dv * falloff;
      }
    }

    const envelope = inside < 0.2 ? 1 : Math.max(0, 1 - (inside - 0.2) / 0.95);
    return [clamp(dx * envelope), clamp(dy * envelope)];
  };
}

export function faceDelta(u, v, face, beauty) {
  if (!face || face.length < 300) return null;
  if (!faceShapeActive(beauty)) return [0, 0];
  const solver = prepareFaceWarp(face, beauty);
  return solver ? solver(u, v) : null;
}

/**
 * Velocity-adaptive landmark smoothing: holds steady when still and tracks fast head turns with near-zero lag.
 */
export function followFace(previous, face) {
  if (!face || face.length < 300) return null;
  if (!previous || previous.length !== face.length) {
    return face.map((point) => ({ x: point.x, y: point.y }));
  }

  const left = face[234];
  const right = face[454];
  const faceW = left && right ? Math.max(0.08, Math.hypot(right.x - left.x, right.y - left.y)) : 0.3;

  let motionSum = 0;
  let count = 0;
  for (let i = 0; i < MOTION_ANCHORS.length; i += 1) {
    const idx = MOTION_ANCHORS[i];
    const curr = face[idx];
    const prev = previous[idx];
    if (!curr || !prev) continue;
    motionSum += Math.hypot(curr.x - prev.x, curr.y - prev.y);
    count += 1;
  }

  const speed = count ? (motionSum / count) / faceW : 0;
  if (speed > 0.22) {
    return face.map((point) => ({ x: point.x, y: point.y }));
  }

  const alpha = Math.min(0.95, 0.28 + speed * 7.5);
  const keep = 1 - alpha;
  const next = new Array(face.length);
  for (let index = 0; index < face.length; index += 1) {
    const point = face[index];
    const prev = previous[index];
    next[index] = {
      x: prev.x * keep + point.x * alpha,
      y: prev.y * keep + point.y * alpha,
    };
  }
  return next;
}
