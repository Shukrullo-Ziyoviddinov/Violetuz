const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const LEFT_EYE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const RIGHT_EYE = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];
const LEFT_BROW = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
const RIGHT_BROW = [336, 296, 334, 293, 300, 285, 295, 282, 283, 276];
const LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];

const HAIR_CLASS = 1;

const pointsOf = (face, indices) => {
  const points = [];
  indices.forEach((index) => {
    const point = face[index];
    if (point) points.push(point);
  });
  return points.length >= 3 ? points : null;
};

const pullIn = (point, face) => {
  const left = face[234];
  const right = face[454];
  const brow = face[10];
  const chin = face[152];
  const cx = left && right ? (left.x + right.x) * 0.5 : point.x;
  const top = brow ? brow.y : point.y;
  const bottom = chin ? chin.y : point.y;
  const cy = top + (bottom - top) * 0.46;
  const dy = point.y - cy;
  return {
    x: cx + (point.x - cx) * 0.9,
    y: cy + dy * (dy > 0 ? 0.58 : 0.86),
  };
};

const trace = (ctx, points, width, height, face) => {
  ctx.beginPath();
  points.forEach((point, index) => {
    const placed = face ? pullIn(point, face) : point;
    const x = placed.x * width;
    const y = placed.y * height;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
};

export function createFeatureMask() {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const hard = document.createElement('canvas');
  const hardCtx = hard.getContext('2d');
  if (!ctx || !hardCtx) return null;

  const cut = (face, indices, width, height, thickness) => {
    const points = pointsOf(face, indices);
    if (!points) return;
    trace(hardCtx, points, width, height, null);
    hardCtx.lineWidth = thickness;
    hardCtx.stroke();
    hardCtx.fill();
  };

  return {
    canvas,

    paint(width, height, landmarks) {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      if (hard.width !== width || hard.height !== height) {
        hard.width = width;
        hard.height = height;
      }
      hardCtx.setTransform(1, 0, 0, 1, 0, 0);
      hardCtx.globalCompositeOperation = 'source-over';
      hardCtx.clearRect(0, 0, width, height);
      const face = landmarks;
      const oval = face ? pointsOf(face, FACE_OVAL) : null;
      if (!oval) {
        ctx.clearRect(0, 0, width, height);
        return null;
      }
      hardCtx.fillStyle = '#fff';
      hardCtx.strokeStyle = '#fff';
      trace(hardCtx, oval, width, height, face);
      hardCtx.fill();

      const left = face[234];
      const right = face[454];
      const span = left && right
        ? Math.hypot((right.x - left.x) * width, (right.y - left.y) * height)
        : width * 0.35;
      const thick = Math.max(8, span * 0.11);
      hardCtx.globalCompositeOperation = 'destination-out';
      hardCtx.fillStyle = '#000';
      hardCtx.strokeStyle = '#000';
      hardCtx.lineJoin = 'round';
      hardCtx.lineCap = 'round';
      cut(face, LEFT_EYE, width, height, thick);
      cut(face, RIGHT_EYE, width, height, thick);
      cut(face, LEFT_BROW, width, height, thick * 0.7);
      cut(face, RIGHT_BROW, width, height, thick * 0.7);
      cut(face, LIPS, width, height, thick * 0.45);
      hardCtx.globalCompositeOperation = 'source-over';

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, width, height);
      ctx.filter = `blur(${Math.max(12, span * 0.07)}px)`;
      ctx.drawImage(hard, 0, 0);
      ctx.filter = 'none';

      const nose = face[1] || face[4];
      return nose ? { x: nose.x, y: nose.y } : { x: 0.5, y: 0.45 };
    },

    destroy() {
      canvas.width = 0;
      canvas.height = 0;
      hard.width = 0;
      hard.height = 0;
    },
  };
}

export function hairBuffer(categoryMask) {
  if (!categoryMask || typeof categoryMask.getAsUint8Array !== 'function') return null;
  const source = categoryMask.getAsUint8Array();
  if (!source?.length || !categoryMask.width || !categoryMask.height) return null;
  const data = new Uint8Array(source.length);
  let hairPixels = 0;
  for (let index = 0; index < source.length; index += 1) {
    if (source[index] !== HAIR_CLASS) continue;
    data[index] = 255;
    hairPixels += 1;
  }
  if (!hairPixels || hairPixels > source.length * 0.7) return null;
  return { data, width: categoryMask.width, height: categoryMask.height };
}
