export const smoothAmount = (beauty) => Math.min(1, Math.max(0, Number(beauty?.smooth) || 0) / 100);
export const clearAmount = (beauty) => Math.min(1, Math.max(0, Number(beauty?.clear) || 0) / 100);
export const denoiseAmount = (beauty) => Math.min(1, Math.max(0, Number(beauty?.denoise) || 0) / 100);

export const bilateralPassFragment = `
precision highp float;
uniform sampler2D uTex;
uniform vec2 uStep;
uniform float uRange;
varying vec2 vUv;

void main() {
  vec3 center = texture2D(uTex, vUv).rgb;
  vec3 sum = center;
  float weight = 1.0;
  for (int i = -4; i <= 4; i++) {
    if (i == 0) continue;
    float fi = float(i);
    vec3 sampleColor = texture2D(uTex, vUv + uStep * fi).rgb;
    vec3 delta = sampleColor - center;
    float spatial = exp(-(fi * fi) * 0.14);
    float range = exp(-dot(delta, delta) * uRange);
    float w = spatial * range;
    sum += sampleColor * w;
    weight += w;
  }
  gl_FragColor = vec4(sum / max(weight, 0.0001), 1.0);
}
`;

export const beautyCompositeFragment = `
precision highp float;
uniform sampler2D uSource;
uniform sampler2D uLowpass;
uniform sampler2D uMask;
uniform sampler2D uHair;
uniform vec2 uMaskTexel;
uniform float uHasFace;
uniform float uSmooth;
uniform float uRetouch;
uniform float uTone;
uniform float uBrighten;
uniform float uContour;
uniform float uClear;
uniform float uDenoise;
uniform float uAspect;
uniform vec2 uFaceCenter;
uniform vec2 uFaceSize;
uniform vec2 uFaceAxis;
uniform vec2 uSkin0;
uniform vec2 uSkin1;
uniform vec2 uSkin2;
uniform vec2 uSkin3;
varying vec2 vUv;

const vec3 LUMA_W = vec3(0.299, 0.587, 0.114);

vec2 rgbToCbCr(vec3 c) {
  float cb = 0.5 - 0.168736 * c.r - 0.331264 * c.g + 0.5 * c.b;
  float cr = 0.5 + 0.5 * c.r - 0.418688 * c.g - 0.081312 * c.b;
  return vec2(cb, cr);
}

vec3 shiftCbCr(vec3 c, vec2 dCC) {
  float dR = 1.402 * dCC.y;
  float dG = -0.344136 * dCC.x - 0.714136 * dCC.y;
  float dB = 1.772 * dCC.x;
  return clamp(c + vec3(dR, dG, dB), 0.0, 1.0);
}

float skinPrior(vec3 c) {
  vec2 cc = rgbToCbCr(c);
  float y = dot(c, LUMA_W);
  float cbOk = smoothstep(0.26, 0.33, cc.x) * (1.0 - smoothstep(0.49, 0.56, cc.x));
  float crOk = smoothstep(0.50, 0.54, cc.y) * (1.0 - smoothstep(0.71, 0.78, cc.y));
  float warmOk = smoothstep(-0.01, 0.04, cc.y - cc.x);
  float lumaOk = smoothstep(0.03, 0.12, y);
  return cbOk * crOk * warmOk * lumaOk;
}

vec3 sampleMaskSoft(vec2 uv) {
  vec2 t = uMaskTexel * 1.8;
  vec3 m = texture2D(uMask, uv).rgb * 0.40;
  m += texture2D(uMask, uv + vec2(t.x, 0.0)).rgb * 0.15;
  m += texture2D(uMask, uv - vec2(t.x, 0.0)).rgb * 0.15;
  m += texture2D(uMask, uv + vec2(0.0, t.y)).rgb * 0.15;
  m += texture2D(uMask, uv - vec2(0.0, t.y)).rgb * 0.15;
  return m;
}

void main() {
  vec3 center = texture2D(uSource, vUv).rgb;
  vec3 low = texture2D(uLowpass, vUv).rgb;
  vec3 work = center;

  vec3 s0 = texture2D(uSource, uSkin0).rgb;
  vec3 s1 = texture2D(uSource, uSkin1).rgb;
  vec3 s2 = texture2D(uSource, uSkin2).rgb;
  vec3 s3 = texture2D(uSource, uSkin3).rgb;
  float w0 = skinPrior(s0) + 0.05;
  float w1 = skinPrior(s1) + 0.05;
  float w2 = skinPrior(s2) + 0.05;
  float w3 = skinPrior(s3) + 0.05;
  float wSum = w0 + w1 + w2 + w3;
  vec2 refCbCr = (rgbToCbCr(s0) * w0 + rgbToCbCr(s1) * w1 + rgbToCbCr(s2) * w2 + rgbToCbCr(s3) * w3) / wSum;

  vec3 maskRgb = sampleMaskSoft(vUv);
  float faceMask = maskRgb.r;
  float eyeMask = maskRgb.g;
  float lipMask = maskRgb.b;

  vec2 ccLow = rgbToCbCr(low);
  float refDist = length(ccLow - refCbCr);
  float adaptiveMatch = exp(-refDist * refDist * 40.0);
  float lumaFloor = smoothstep(0.015, 0.06, dot(low, LUMA_W));
  float skinLock = clamp(max(adaptiveMatch, skinPrior(low) * 0.72), 0.0, 1.0) * lumaFloor;
  float skinGate = smoothstep(0.06, 0.52, skinLock);
  float hair = smoothstep(0.35, 0.85, texture2D(uHair, vUv).r);
  float cover = uHasFace * faceMask * skinGate * (1.0 - hair);

  if (uDenoise > 0.001) {
    vec2 curCC = rgbToCbCr(work);
    vec2 cleanCC = mix(curCC, ccLow, uDenoise * 0.55);
    work = shiftCbCr(work, cleanCC - curCC);
    float yDiff = abs(dot(work - low, LUMA_W));
    float grainMask = 1.0 - smoothstep(0.015, 0.055, yDiff);
    work = mix(work, low, uDenoise * 0.28 * grainMask);
  }

  if (uSmooth > 0.001 && cover > 0.01) {
    vec3 high = work - low;
    float detailMag = length(high);
    float edgeKeep = smoothstep(0.035, 0.16, detailMag);
    float textureKeep = mix(0.24, 1.0, edgeKeep);
    vec3 smoothed = low + high * mix(1.0, textureKeep, uSmooth * 0.92);
    work = mix(work, smoothed, cover * clamp(uSmooth * 1.05, 0.0, 1.0));
  }

  if (uRetouch > 0.001 && cover > 0.01) {
    float lowY = dot(low, LUMA_W);
    float curY = dot(work, LUMA_W);
    float shadowLift = max(0.0, lowY - curY) * uRetouch * 0.48;
    work = clamp(work + shadowLift * cover, 0.0, 1.0);
    vec2 curCC = rgbToCbCr(work);
    vec2 evenCC = mix(curCC, refCbCr, uRetouch * 0.24 * cover);
    work = shiftCbCr(work, evenCC - curCC);
  }

  if (uTone > 0.001 && cover > 0.01) {
    float curY = dot(work, LUMA_W);
    float mid = sin(clamp(curY, 0.0, 1.0) * 3.14159265);
    work = clamp(work + vec3(0.068, 0.022, -0.026) * (uTone * mid * cover), 0.0, 1.0);
  }

  if (uBrighten > 0.001 && cover > 0.01) {
    vec3 lit = 1.0 - (1.0 - work) * (1.0 - vec3(0.18 * uBrighten));
    work = mix(work, lit, cover * 0.85);
  }

  if (uContour > 0.001 && cover > 0.01) {
    vec2 d = (vUv - uFaceCenter) * vec2(uAspect, 1.0);
    float lx = dot(d, uFaceAxis);
    float ly = dot(d, vec2(-uFaceAxis.y, uFaceAxis.x));
    float fx = lx / max(0.08, uFaceSize.x * uAspect);
    float fy = ly / max(0.08, uFaceSize.y);
    float bridge = exp(-(fx * fx * 95.0 + (fy - 0.04) * (fy - 0.04) * 28.0));
    float browGlow = exp(-(fx * fx * 32.0 + (fy - 0.24) * (fy - 0.24) * 45.0));
    float tHighlight = clamp(bridge * 0.75 + browGlow * 0.5, 0.0, 1.0);
    float cheekShade = smoothstep(0.24, 0.45, abs(fx)) * exp(-((fy + 0.08) * (fy + 0.08)) * 18.0);
    float jawShade = smoothstep(0.20, 0.44, abs(fx)) * smoothstep(-0.18, -0.45, fy);
    float sculpt = clamp(cheekShade * 0.85 + jawShade * 0.5, 0.0, 1.0);
    work *= 1.0 - sculpt * uContour * 0.14 * cover;
    work = clamp(work + work * (tHighlight * uContour * 0.09 * cover), 0.0, 1.0);
  }

  if (uClear > 0.001) {
    vec3 clarityDetail = work - low;
    float detailWeight = mix(0.26, 0.08, cover);
    detailWeight = max(detailWeight, eyeMask * 0.75 * uHasFace);
    detailWeight = max(detailWeight, lipMask * 0.30 * uHasFace);
    work = clamp(work + clarityDetail * (uClear * detailWeight), 0.0, 1.0);
    float eyePop = eyeMask * uHasFace * uClear * 0.05;
    work = clamp(work * (1.0 + eyePop), 0.0, 1.0);
  }

  gl_FragColor = vec4(clamp(work, 0.0, 1.0), 1.0);
}
`;

export const smoothFragment = `
precision mediump float;
uniform sampler2D uTex;
uniform sampler2D uSource;
uniform sampler2D uMask;
uniform sampler2D uHair;
uniform float uAmount;
uniform vec2 uTexel;
varying vec2 vUv;

float protect() {
  float skin = smoothstep(0.2, 0.72, texture2D(uMask, vUv).r);
  float hair = smoothstep(0.35, 0.9, texture2D(uHair, vUv).r);
  return skin * (1.0 - hair);
}

void main() {
  vec3 center = texture2D(uSource, vUv).rgb;
  float cover = protect();
  if (cover < 0.04) {
    gl_FragColor = vec4(center, 1.0);
    return;
  }
  vec3 sum = vec3(0.0);
  float weight = 0.0;
  float radius = 2.0 + uAmount * 6.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 offset = vec2(float(x), float(y)) * uTexel * radius;
      vec3 sampleColor = texture2D(uSource, vUv + offset).rgb;
      float spatial = exp(-float(x * x + y * y) * 0.65);
      vec3 delta = sampleColor - center;
      float range = exp(-dot(delta, delta) * 12.0);
      float sampleWeight = spatial * range;
      sum += sampleColor * sampleWeight;
      weight += sampleWeight;
    }
  }
  vec3 base = sum / max(weight, 0.0001);
  vec3 made = base + (center - base) * 0.25;
  gl_FragColor = vec4(mix(center, made, cover), 1.0);
}
`;
