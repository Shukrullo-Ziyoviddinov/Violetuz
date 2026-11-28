const BODY_SKIN = 2;
const FACE_SKIN = 3;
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

const trace = (ctx, points, width, height) => {
  ctx.beginPath();
  points.forEach((point, index) => {
    const x = point.x * width;
    const y = point.y * height;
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
  const skinCanvas = document.createElement('canvas');
  const skinCtx = skinCanvas.getContext('2d');
  let skinImage = null;
  if (!ctx || !hardCtx || !skinCtx) return null;

  const cut = (face, indices, width, height, thickness) => {
    const points = pointsOf(face, indices);
    if (!points) return;
    trace(hardCtx, points, width, height);
    hardCtx.lineWidth = thickness;
    hardCtx.stroke();
    hardCtx.fill();
  };

  const stampSkin = (pack) => {
    const sw = pack.width;
    const sh = pack.height;
    if (skinCanvas.width !== sw || skinCanvas.height !== sh) {
      skinCanvas.width = sw;
      skinCanvas.height = sh;
      skinImage = null;
    }
    if (!skinImage) skinImage = skinCtx.createImageData(sw, sh);
    const pixels = skinImage.data;
    const source = pack.data;
    const limit = Math.min(source.length, sw * sh);
    for (let index = 0; index < limit; index += 1) {
      const value = source[index];
      const offset = index * 4;
      pixels[offset] = value;
      pixels[offset + 1] = value;
      pixels[offset + 2] = value;
      pixels[offset + 3] = value;
    }
    skinCtx.putImageData(skinImage, 0, 0);
  };

  return {
    canvas,

    paint(width, height, landmarks, skinPack) {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      if (hard.width !== width || hard.height !== height) {
        hard.width = width;
        hard.height = height;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const face = landmarks;
      if (!skinPack?.data?.length || !skinPack.width || !skinPack.height) return null;

      stampSkin(skinPack);
      hardCtx.setTransform(1, 0, 0, 1, 0, 0);
      hardCtx.globalCompositeOperation = 'source-over';
      hardCtx.clearRect(0, 0, width, height);
      hardCtx.imageSmoothingEnabled = true;
      hardCtx.drawImage(skinCanvas, 0, 0, width, height);

      if (face) {
        const left = face[234];
        const right = face[454];
        const span = left && right
          ? Math.hypot((right.x - left.x) * width, (right.y - left.y) * height)
          : width * 0.35;
        const thick = Math.max(6, span * 0.07);
        hardCtx.globalCompositeOperation = 'destination-out';
        hardCtx.fillStyle = '#000';
        hardCtx.strokeStyle = '#000';
        hardCtx.lineJoin = 'round';
        hardCtx.lineCap = 'round';
        cut(face, LEFT_EYE, width, height, thick);
        cut(face, RIGHT_EYE, width, height, thick);
        cut(face, LEFT_BROW, width, height, thick * 0.55);
        cut(face, RIGHT_BROW, width, height, thick * 0.55);
        cut(face, LIPS, width, height, thick * 0.32);
        hardCtx.globalCompositeOperation = 'source-over';
      }

      const feather = Math.max(2, Math.round(Math.min(width, height) * 0.006));
      ctx.filter = `blur(${feather}px)`;
      ctx.drawImage(hard, 0, 0);
      ctx.filter = 'none';

      const nose = face?.[1] || face?.[4];
      return nose ? { x: nose.x, y: nose.y } : { x: 0.5, y: 0.45 };
    },

    destroy() {
      canvas.width = 0;
      canvas.height = 0;
      hard.width = 0;
      hard.height = 0;
      skinCanvas.width = 0;
      skinCanvas.height = 0;
      skinImage = null;
    },
  };
}

export function splitSkin(categoryMask) {
  if (!categoryMask || typeof categoryMask.getAsUint8Array !== 'function') return null;
  const source = categoryMask.getAsUint8Array();
  if (!source?.length || !categoryMask.width || !categoryMask.height) return null;
  const skin = new Uint8Array(source.length);
  const hair = new Uint8Array(source.length);
  let skinPixels = 0;
  let hairPixels = 0;
  for (let index = 0; index < source.length; index += 1) {
    const value = source[index];
    if (value === FACE_SKIN || value === BODY_SKIN) {
      skin[index] = 255;
      skinPixels += 1;
    } else if (value === HAIR_CLASS) {
      hair[index] = 255;
      hairPixels += 1;
    }
  }
  return {
    skin: skinPixels ? {
      data: skin,
      width: categoryMask.width,
      height: categoryMask.height,
      skinRatio: skinPixels / source.length,
    } : null,
    hair: hairPixels && hairPixels < source.length * 0.7
      ? { data: hair, width: categoryMask.width, height: categoryMask.height }
      : null,
  };
}

const FACE_PROBES = [1, 4, 10, 50, 280, 152, 234, 454];

const sampleMask = (pack, x, y) => {
  const px = Math.min(pack.width - 1, Math.max(0, Math.round(x * (pack.width - 1))));
  const py = Math.min(pack.height - 1, Math.max(0, Math.round(y * (pack.height - 1))));
  return pack.data[py * pack.width + px] || 0;
};

const faceScore = (pack, face) => {
  let hit = 0;
  let seen = 0;
  FACE_PROBES.forEach((index) => {
    const point = face[index];
    if (!point) return;
    seen += 1;
    if (sampleMask(pack, point.x, point.y) > 128) hit += 1;
  });
  return seen ? hit / seen : 0;
};

const flipMaskRows = (pack) => {
  const data = new Uint8Array(pack.data.length);
  const { width, height } = pack;
  for (let y = 0; y < height; y += 1) {
    const from = y * width;
    data.set(pack.data.subarray(from, from + width), (height - 1 - y) * width);
  }
  return { data, width, height, skinRatio: pack.skinRatio };
};

export function fitSkinToFace(pack, face) {
  if (!face || !pack?.data?.length || !pack.width || !pack.height) return null;
  const ratio = pack.skinRatio || 0;
  if (ratio <= 0 || ratio > 0.8) return null;
  if (faceScore(pack, face) >= 0.5) return pack;
  const flipped = flipMaskRows(pack);
  if (faceScore(flipped, face) >= 0.5) return flipped;
  return null;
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
