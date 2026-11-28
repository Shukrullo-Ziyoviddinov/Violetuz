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
  float cover = protect();
  if (cover < 0.04) {
    gl_FragColor = vec4(current, 1.0);
    return;
  }
  float luma = dot(current, vec3(0.299, 0.587, 0.114));
  float mid = sin(clamp(luma, 0.0, 1.0) * 3.14159265);
  vec3 even = mix(current, vec3(luma), uRetouch * 0.08);
  vec3 warm = clamp(even + vec3(0.068, 0.022, -0.026) * (uTone * mid), 0.0, 1.0);
  gl_FragColor = vec4(mix(current, warm, cover), 1.0);
}
`;
