export const smoothAmount = (beauty) => Math.min(1, Math.max(0, Number(beauty?.smooth) || 0) / 100);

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
  float radius = 2.0 + uAmount * 8.0;
  vec3 weightLuma = vec3(0.299, 0.587, 0.114);
  float centerLuma = dot(center, weightLuma);
  float edge = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 offset = vec2(float(x), float(y)) * uTexel * radius;
      vec3 sampleColor = texture2D(uSource, vUv + offset).rgb;
      float spatial = exp(-float(x * x + y * y) * 0.65);
      vec3 delta = sampleColor - center;
      float range = exp(-dot(delta, delta) * 8.0);
      float sampleWeight = spatial * range;
      sum += sampleColor * sampleWeight;
      weight += sampleWeight;
      edge = max(edge, abs(dot(sampleColor, weightLuma) - centerLuma));
    }
  }
  vec3 base = sum / max(weight, 0.0001);
  float sharp = smoothstep(0.02, 0.12, edge);
  float keep = mix(clamp(1.0 - uAmount * 0.9, 0.18, 1.0), 1.0, sharp);
  vec3 made = base + (center - base) * keep;
  gl_FragColor = vec4(mix(center, made, cover), 1.0);
}
`;
