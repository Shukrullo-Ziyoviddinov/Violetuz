const BODY_SKIN = 2;
const FACE_SKIN = 3;
const HAIR_CLASS = 1;

const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
  397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
  172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];
const LEFT_EYE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const RIGHT_EYE = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];
const LEFT_BROW = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
const RIGHT_BROW = [336, 296, 334, 293, 300, 285, 295, 282, 283, 276];
const LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const LEFT_NOSTRIL = [98, 97, 2, 19, 94, 141];
const RIGHT_NOSTRIL = [327, 326, 2, 19, 94, 370];

const MASK_EDGE = 256;
const even = (value) => Math.max(2, Math.round(value / 2) * 2);

const pointsOf = (face, indices) => {
  const points = [];
  for (let i = 0; i < indices.length; i += 1) {
    const point = face[indices[i]];
    if (point) points.push(point);
  }
  return points.length >= 3 ? points : null;
};

const avgPoint = (face, indices) => {
  let x = 0;
  let y = 0;
  let count = 0;
  for (let i = 0; i < indices.length; i += 1) {
    const p = face[indices[i]];
    if (!p) continue;
    x += p.x;
    y += p.y;
    count += 1;
  }
  return count ? { x: x / count, y: y / count } : null;
};

const trace = (ctx, points, width, height) => {
  ctx.beginPath();
  for (let index = 0; index < points.length; index += 1) {
    const x = points[index].x * width;
    const y = points[index].y * height;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
};

const safeUv = (point, fallback) => {
  const x = Math.min(0.98, Math.max(0.02, point?.x ?? fallback.x));
  const y = Math.min(0.98, Math.max(0.02, point?.y ?? fallback.y));
  return { x, y: 1 - y };
};

export function createFeatureMask() {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const skinBuf = document.createElement('canvas');
  const skinCtx = skinBuf.getContext('2d');
  const temp = document.createElement('canvas');
  const tempCtx = temp.getContext('2d');
  let skinImage = null;
  if (!ctx || !skinCtx || !tempCtx) return null;

  const cut = (targetCtx, face, indices, width, height, thickness) => {
    const points = pointsOf(face, indices);
    if (!points) return;
    trace(targetCtx, points, width, height);
    if (thickness > 0) {
      targetCtx.lineWidth = thickness;
      targetCtx.stroke();
    }
    targetCtx.fill();
  };

  const paintRegion = (targetCtx, face, indices, width, height, fillStyle, strokeWidth = 0) => {
    const points = pointsOf(face, indices);
    if (!points) return;
    trace(targetCtx, points, width, height);
    targetCtx.fillStyle = fillStyle;
    targetCtx.fill();
    if (strokeWidth > 0) {
      targetCtx.strokeStyle = fillStyle;
      targetCtx.lineWidth = strokeWidth;
      targetCtx.lineJoin = 'round';
      targetCtx.lineCap = 'round';
      targetCtx.stroke();
    }
  };

  const stampSkin = (pack) => {
    const sw = pack.width;
    const sh = pack.height;
    if (skinBuf.width !== sw || skinBuf.height !== sh) {
      skinBuf.width = sw;
      skinBuf.height = sh;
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
      pixels[offset + 1] = 0;
      pixels[offset + 2] = 0;
      pixels[offset + 3] = value;
    }
    skinCtx.putImageData(skinImage, 0, 0);
  };

  return {
    canvas,

    /**
     * Paints a compact multi-channel face mask (R=skin, G=eyes, B=lips) and returns pose/skin metadata.
     */
    paint(width, height, landmarks, skinPack) {
      const long = Math.max(width, height) || 1;
      const scale = long > MASK_EDGE ? MASK_EDGE / long : 1;
      const mw = even(width * scale);
      const mh = even(height * scale);

      if (canvas.width !== mw || canvas.height !== mh) {
        canvas.width = mw;
        canvas.height = mh;
      }
      if (temp.width !== mw || temp.height !== mh) {
        temp.width = mw;
        temp.height = mh;
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, mw, mh);

      const face = landmarks;
      if (!face || face.length < 300) {
        if (skinPack?.data?.length && skinPack.width && skinPack.height) {
          stampSkin(skinPack);
          ctx.drawImage(skinBuf, 0, 0, mw, mh);
        }
        return null;
      }

      const left = face[234];
      const right = face[454];
      const brow = face[10];
      const chin = face[152];
      const nose = face[1] || face[4];
      const faceW = left && right ? Math.max(0.08, Math.hypot(right.x - left.x, right.y - left.y)) : 0.35;
      const faceH = brow && chin ? Math.max(0.08, Math.hypot(chin.x - brow.x, chin.y - brow.y)) : faceW * 1.25;
      const span = faceW * mw;
      const thick = Math.max(2, span * 0.055);

      // Build skin layer (R channel) on temp canvas so cutouts stay crisp without CPU blur
      tempCtx.setTransform(1, 0, 0, 1, 0, 0);
      tempCtx.globalCompositeOperation = 'source-over';
      tempCtx.clearRect(0, 0, mw, mh);

      // Neck extension below jaw/chin so transitions stay natural (chroma-locked on GPU)
      const jawL = face[172] || left;
      const jawR = face[397] || right;
      if (jawL && jawR && chin) {
        const downY = Math.min(0.99, chin.y + faceH * 0.42);
        const dx = (jawR.x - jawL.x) * 0.14;
        const neckPts = [
          jawL,
          face[149] || jawL,
          chin,
          face[378] || jawR,
          jawR,
          { x: jawR.x - dx, y: downY },
          { x: jawL.x + dx, y: downY },
        ];
        trace(tempCtx, neckPts, mw, mh);
        tempCtx.fillStyle = 'rgba(255, 0, 0, 0.72)';
        tempCtx.fill();
      }

      // Primary face oval locked to current landmarks
      paintRegion(tempCtx, face, FACE_OVAL, mw, mh, '#ff0000', Math.max(2, span * 0.032));

      // Blend optional external skinPack softly if supplied
      if (skinPack?.data?.length && skinPack.width && skinPack.height) {
        stampSkin(skinPack);
        tempCtx.globalAlpha = 0.35;
        tempCtx.drawImage(skinBuf, 0, 0, mw, mh);
        tempCtx.globalAlpha = 1;
      }

      // Punch out eyes, eyebrows, lips, and nostrils so facial details stay razor-sharp
      tempCtx.globalCompositeOperation = 'destination-out';
      tempCtx.fillStyle = '#000';
      tempCtx.strokeStyle = '#000';
      tempCtx.lineJoin = 'round';
      tempCtx.lineCap = 'round';
      cut(tempCtx, face, LEFT_EYE, mw, mh, thick);
      cut(tempCtx, face, RIGHT_EYE, mw, mh, thick);
      cut(tempCtx, face, LEFT_BROW, mw, mh, thick * 0.65);
      cut(tempCtx, face, RIGHT_BROW, mw, mh, thick * 0.65);
      cut(tempCtx, face, LIPS, mw, mh, thick * 0.42);
      cut(tempCtx, face, LEFT_NOSTRIL, mw, mh, thick * 0.25);
      cut(tempCtx, face, RIGHT_NOSTRIL, mw, mh, thick * 0.25);

      ctx.drawImage(temp, 0, 0);

      // Paint G=eyes and B=lips additive channels for clarity/preservation
      ctx.globalCompositeOperation = 'lighter';
      paintRegion(ctx, face, LEFT_EYE, mw, mh, 'rgb(0, 255, 0)', Math.max(1, thick * 0.45));
      paintRegion(ctx, face, RIGHT_EYE, mw, mh, 'rgb(0, 255, 0)', Math.max(1, thick * 0.45));
      paintRegion(ctx, face, LIPS, mw, mh, 'rgb(0, 0, 255)', Math.max(1, thick * 0.2));
      ctx.globalCompositeOperation = 'source-over';

      const aspect = width / Math.max(1, height);
      const eyeL = avgPoint(face, [33, 133]) || face[33];
      const eyeR = avgPoint(face, [263, 362]) || face[263];
      let cosA = 1;
      let sinA = 0;
      if (eyeL && eyeR) {
        const ex = (eyeR.x - eyeL.x) * aspect;
        const ey = -(eyeR.y - eyeL.y);
        const len = Math.hypot(ex, ey) || 1;
        cosA = ex / len;
        sinA = ey / len;
      }

      const centerX = left && right ? (left.x + right.x) * 0.5 : (nose?.x ?? 0.5);
      const centerY = brow && chin ? (brow.y + chin.y) * 0.5 : (nose?.y ?? 0.5);

      return {
        nose: nose ? { x: nose.x, y: nose.y } : { x: 0.5, y: 0.45 },
        faceCenter: { x: centerX, y: 1 - centerY },
        faceSize: { w: faceW, h: faceH },
        faceAxis: { cosA, sinA },
        skinSamples: [
          safeUv(face[50] || face[118], { x: centerX - faceW * 0.22, y: centerY }),
          safeUv(face[280] || face[347], { x: centerX + faceW * 0.22, y: centerY }),
          safeUv(face[205] || face[101], { x: centerX - faceW * 0.16, y: centerY + faceH * 0.1 }),
          safeUv(face[425] || face[330], { x: centerX + faceW * 0.16, y: centerY + faceH * 0.1 }),
        ],
      };
    },

    destroy() {
      canvas.width = 0;
      canvas.height = 0;
      temp.width = 0;
      temp.height = 0;
      skinBuf.width = 0;
      skinBuf.height = 0;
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
