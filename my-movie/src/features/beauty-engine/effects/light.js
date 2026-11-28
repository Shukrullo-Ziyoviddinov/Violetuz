export const lightAmount = (beauty) => Math.min(1, Math.max(0, Number(beauty?.brighten) || 0) / 100);

export const lightFragment = `
precision mediump float;
uniform sampler2D uTex;
uniform sampler2D uMask;
uniform sampler2D uHair;
uniform float uAmount;
varying vec2 vUv;

float protect() {
  float skin = smoothstep(0.2, 0.72, texture2D(uMask, vUv).r);
  float hair = smoothstep(0.35, 0.9, texture2D(uHair, vUv).r);
  return skin * (1.0 - hair);
}

void main() {
  vec3 current = texture2D(uTex, vUv).rgb;
  vec3 lifted = current * (1.0 + 0.05 * uAmount) + vec3(0.015, 0.01, 0.006) * uAmount;
  gl_FragColor = vec4(mix(current, lifted, protect()), 1.0);
}
`;
