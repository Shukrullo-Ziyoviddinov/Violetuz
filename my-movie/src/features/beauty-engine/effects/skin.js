export const skinRetouch = (beauty) => Math.min(1, Math.max(0, Number(beauty?.retouch) || 0) / 100);
export const skinTone = (beauty) => Math.min(1, Math.max(0, Number(beauty?.tone) || 0) / 100);
export const skinActive = (beauty) => skinRetouch(beauty) > 0 || skinTone(beauty) > 0;

export const skinFragment = `
precision mediump float;
uniform sampler2D uTex;
uniform sampler2D uMask;
uniform sampler2D uHair;
uniform float uRetouch;
uniform float uTone;
uniform vec2 uTexel;
varying vec2 vUv;

float protect() {
  float skin = smoothstep(0.2, 0.72, texture2D(uMask, vUv).r);
  float hair = smoothstep(0.35, 0.9, texture2D(uHair, vUv).r);
  return skin * (1.0 - hair);
}

void main() {
  vec3 current = texture2D(uTex, vUv).rgb;
  float luma = dot(current, vec3(0.299, 0.587, 0.114));
  vec3 even = mix(current, vec3(luma), uRetouch * 0.08);
  vec3 warm = even + vec3(0.03, 0.01, -0.015) * uTone;
  gl_FragColor = vec4(mix(current, warm, protect()), 1.0);
}
`;
