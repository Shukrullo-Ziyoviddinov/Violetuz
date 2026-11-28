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
  vec3 sum = vec3(0.0);
  float weight = 0.0;
  float radius = 2.0 + uAmount * 16.0;
  for (int y = -2; y <= 2; y++) {
    for (int x = -2; x <= 2; x++) {
      vec2 offset = vec2(float(x), float(y)) * uTexel * radius;
      vec3 sampleColor = texture2D(uSource, vUv + offset).rgb;
      float spatial = exp(-float(x * x + y * y) * 0.45);
      vec3 delta = sampleColor - center;
      float range = exp(-dot(delta, delta) * 3.5);
      float sampleWeight = spatial * range;
      sum += sampleColor * sampleWeight;
      weight += sampleWeight;
    }
  }
  vec3 base = sum / max(weight, 0.0001);
  vec3 weightLuma = vec3(0.299, 0.587, 0.114);
  float span = 4.0;
  float rightLuma = dot(texture2D(uSource, vUv + vec2(uTexel.x * span, 0.0)).rgb, weightLuma);
  float leftLuma = dot(texture2D(uSource, vUv - vec2(uTexel.x * span, 0.0)).rgb, weightLuma);
  float upLuma = dot(texture2D(uSource, vUv + vec2(0.0, uTexel.y * span)).rgb, weightLuma);
  float downLuma = dot(texture2D(uSource, vUv - vec2(0.0, uTexel.y * span)).rgb, weightLuma);
  float edge = smoothstep(0.035, 0.16, length(vec2(rightLuma - leftLuma, upLuma - downLuma)));
  float keep = mix(clamp(1.0 - uAmount * 1.35, 0.0, 1.0), 1.0, edge);
  vec3 made = base + (center - base) * keep;
  gl_FragColor = vec4(mix(center, made, protect()), 1.0);
}
`;
