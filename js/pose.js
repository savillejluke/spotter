import { FilesetResolver, PoseLandmarker } from '../vendor/vision_bundle.mjs';

export async function loadPose(o) {
  const model = o.model || 'lite';
  const numPoses = o.numPoses || 4;
  const files = await FilesetResolver.forVisionTasks(new URL('../vendor/wasm', import.meta.url).href);
  const make = (delegate) => PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: new URL('../vendor/pose_' + model + '.task', import.meta.url).href, delegate },
    runningMode: 'VIDEO',
    numPoses,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5
  });
  const want = o.delegate || 'GPU';
  try {
    const p = await make(want);
    return { pose: p, delegate: want };
  } catch (e) {
    const p = await make('CPU');
    return { pose: p, delegate: 'CPU' };
  }
}
