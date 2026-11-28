import { BEAUTY_MODELS } from '../config/localAssets.js';
import { settleDelegate, visionRuntime } from './visionRuntime.js';

const faceOptions = (delegate) => ({
  baseOptions: {
    modelAssetPath: BEAUTY_MODELS.faceLandmarker,
    delegate,
  },
  runningMode: 'VIDEO',
  numFaces: 1,
  minFaceDetectionConfidence: 0.35,
  minFacePresenceConfidence: 0.35,
  minTrackingConfidence: 0.35,
});

const createFace = (delegate) => visionRuntime().then(({ vision, fileset }) => (
  vision.FaceLandmarker.createFromOptions(fileset, faceOptions(delegate))
));

export function loadFaceLandmarker(delegate) {
  if (delegate === 'CPU') return createFace('CPU');
  const agent = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  return settleDelegate(createFace, agent);
}
