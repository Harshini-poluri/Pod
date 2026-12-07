// Copies the MediaPipe wasm runtime into public/ and downloads the two
// models (about 16 MB together) the effects pipeline needs, so the app serves everything itself and
// never depends on a CDN at call time. Safe to re-run: it skips what exists.
import { cp, mkdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const wasmSrc = path.join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const wasmDest = path.join(root, 'public/mediapipe/wasm');
const modelDir = path.join(root, 'public/models');

const MODELS = {
  'selfie_multiclass_256x256.tflite':
    'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite',
  'blaze_face_short_range.tflite':
    'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
};

const exists = (p) => stat(p).then(() => true, () => false);

await mkdir(wasmDest, { recursive: true });
await cp(wasmSrc, wasmDest, { recursive: true });

await mkdir(modelDir, { recursive: true });
for (const [name, url] of Object.entries(MODELS)) {
  const dest = path.join(modelDir, name);
  if (await exists(dest)) continue;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await writeFile(dest, Buffer.from(await res.arrayBuffer()));
    console.log(`[setup] downloaded ${name}`);
  } catch (err) {
    // Not fatal: the app still runs, backgrounds/emoji covers just stay off.
    console.warn(`[setup] could not download ${name} (${err.message}). Effects that need it will be unavailable until you re-run "npm run setup".`);
  }
}
