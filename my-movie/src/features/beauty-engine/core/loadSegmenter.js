import { BEAUTY_MODELS } from '../config/localAssets.js';
import { settleDelegate, visionRuntime } from './visionRuntime.js';

function loadSegmenter(modelPath, options) {
  const agent = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  return settleDelegate((delegate) => visionRuntime().then(({ vision, fileset }) => (
    vision.ImageSegmenter.createFromOptions(fileset, {
      ...options,
      baseOptions: { modelAssetPath: modelPath, delegate },
    })
  )), agent);
}

export function loadPersonSegmenter() {
  return loadSegmenter(BEAUTY_MODELS.selfieSegmenter, {
    runningMode: 'VIDEO',
    outputCategoryMask: true,
    outputConfidenceMasks: false,
  });
}

export function loadHairSegmenter() {
  return loadSegmenter(BEAUTY_MODELS.selfieMulticlass, {
    runningMode: 'VIDEO',
    outputCategoryMask: true,
    outputConfidenceMasks: false,
  });
}
