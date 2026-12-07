// The effects pipeline: camera -> (segmentation, face detection) -> canvas ->
// the MediaStream everyone else receives. Whatever is drawn on the canvas is
// exactly what leaves this machine, so the preview and the call always match.

import type { FaceDetector, ImageSegmenter } from '@mediapipe/tasks-vision';
import { BG_H, BG_W, presetCanvas } from './backgrounds';

const W = BG_W;
const H = BG_H;
const FPS = 30;
// Mask tuning (see writeMask).
const MASK_MEMORY = 0.3;
const EDGE_LOW = 0.5;
const EDGE_HIGH = 0.8;
const EDGE_FEATHER = 'blur(2px)';
const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';

export interface EffectSettings {
  /** 'none' | 'blur' | 'upload' | a preset id from backgrounds.ts */
  bg: string;
  emoji: string | null;
  glow: boolean;
}

export const DEFAULT_EFFECTS: EffectSettings = { bg: 'none', emoji: null, glow: false };

export type FxStatus = 'idle' | 'loading' | 'ready' | 'error';

/** Gentle, never scary. Maps getUserMedia failures to copy. */
export function friendlyMediaError(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  if (name === 'InsecureContext') return 'Cameras only work on a secure (https) link or on localhost. Ask your host for the right one?';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return "We couldn't find a camera or mic. Plug one in and try again?";
  if (name === 'NotReadableError' || name === 'AbortError') return 'Another app is hogging your camera. Close it and try again?';
  return "Camera's being shy. Check your permissions?";
}

export class EffectsPipeline {
  /** Canvas video track + raw mic track. This is what gets sent to peers. */
  readonly stream = new MediaStream();
  readonly hasCam: boolean;
  readonly hasMic: boolean;

  private readonly canvas = document.createElement('canvas');
  private readonly ctx = this.canvas.getContext('2d', { alpha: false })!;
  private readonly frame = document.createElement('canvas');
  private readonly fctx = this.frame.getContext('2d')!;
  private readonly person = document.createElement('canvas');
  private readonly pctx = this.person.getContext('2d')!;
  private readonly maskCanvas = document.createElement('canvas');
  private readonly mctx = this.maskCanvas.getContext('2d')!;
  private maskData: ImageData | null = null;
  private maskPrev: Float32Array | null = null;

  private readonly video = document.createElement('video');
  private timer = 0;
  private dead = false;
  private settings = DEFAULT_EFFECTS;
  private upload: HTMLCanvasElement | null = null;
  private camOn: boolean;
  private frameNo = 0;

  private visionP: Promise<{ mp: typeof import('@mediapipe/tasks-vision'); fileset: Awaited<ReturnType<typeof import('@mediapipe/tasks-vision').FilesetResolver.forVisionTasks>> }> | null = null;
  private seg: ImageSegmenter | null = null;
  private face: FaceDetector | null = null;
  private segState: FxStatus = 'idle';
  private faceState: FxStatus = 'idle';
  private faceBox: { x: number; y: number; size: number } | null = null;

  private statusListeners = new Set<(s: FxStatus) => void>();

  static async create(): Promise<EffectsPipeline> {
    if (!navigator.mediaDevices?.getUserMedia) {
      const e = new Error('insecure context');
      e.name = 'InsecureContext';
      throw e;
    }
    const video: MediaTrackConstraints = { width: { ideal: W }, height: { ideal: H }, frameRate: { ideal: FPS }, facingMode: 'user' };
    const audio: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    let raw: MediaStream;
    try {
      raw = await navigator.mediaDevices.getUserMedia({ video, audio });
    } catch (first) {
      // No camera or no mic shouldn't lock someone out: take whichever one works.
      try {
        raw = await navigator.mediaDevices.getUserMedia({ audio });
      } catch {
        try {
          raw = await navigator.mediaDevices.getUserMedia({ video });
        } catch {
          throw first;
        }
      }
    }
    return new EffectsPipeline(raw);
  }

  private constructor(private readonly raw: MediaStream) {
    this.hasCam = raw.getVideoTracks().length > 0;
    this.hasMic = raw.getAudioTracks().length > 0;
    this.camOn = this.hasCam;
    for (const c of [this.canvas, this.frame, this.person]) {
      c.width = W;
      c.height = H;
    }
    this.video.muted = true;
    this.video.playsInline = true;
    if (this.hasCam) {
      this.video.srcObject = new MediaStream(raw.getVideoTracks());
      void this.video.play().catch(() => {});
    }
    this.paintOff();
    for (const t of this.canvas.captureStream(FPS).getVideoTracks()) this.stream.addTrack(t);
    for (const t of raw.getAudioTracks()) this.stream.addTrack(t);
    // A timer rather than requestAnimationFrame: rAF stops entirely when the
    // tab is hidden, which would freeze your video for everyone the moment you
    // switch tabs. Tabs playing call audio keep their timers running.
    this.tick();
  }

  setSettings(next: EffectSettings) {
    this.settings = next;
    if (!next.emoji) this.faceBox = null;
  }

  setUpload(canvas: HTMLCanvasElement) {
    this.upload = canvas;
  }

  setCam(on: boolean) {
    this.camOn = on && this.hasCam;
    for (const t of this.raw.getVideoTracks()) t.enabled = this.camOn;
    if (!this.camOn) this.paintOff();
  }

  setMic(on: boolean) {
    for (const t of this.raw.getAudioTracks()) t.enabled = on;
  }

  get status(): FxStatus {
    const all = [this.segState, this.faceState];
    if (all.includes('error')) return 'error';
    if (all.includes('loading')) return 'loading';
    return all.includes('ready') ? 'ready' : 'idle';
  }

  onStatus(cb: (s: FxStatus) => void): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  destroy() {
    this.dead = true;
    clearTimeout(this.timer);
    for (const t of [...this.raw.getTracks(), ...this.stream.getTracks()]) t.stop();
    this.video.srcObject = null;
    this.seg?.close();
    this.face?.close();
    this.statusListeners.clear();
  }

  // ---- model loading (lazy: nobody pays for effects they never switch on) ----

  private emitStatus() {
    const s = this.status;
    for (const cb of this.statusListeners) cb(s);
  }

  private vision() {
    this.visionP ??= (async () => {
      const mp = await import('@mediapipe/tasks-vision');
      const fileset = await mp.FilesetResolver.forVisionTasks('/mediapipe/wasm');
      return { mp, fileset };
    })();
    return this.visionP;
  }

  private ensureSegmenter() {
    if (this.segState !== 'idle') return;
    this.segState = 'loading';
    this.emitStatus();
    this.vision()
      .then(async ({ mp, fileset }) => {
        const make = (delegate: 'GPU' | 'CPU') =>
          mp.ImageSegmenter.createFromOptions(fileset, {
            // The multiclass selfie model: bigger than the basic one, but far better at
            // hair, ears and shoulders. Channel 0 of its output is "background".
            baseOptions: { modelAssetPath: '/models/selfie_multiclass_256x256.tflite', delegate },
            runningMode: 'VIDEO',
            outputCategoryMask: false,
            outputConfidenceMasks: true,
          });
        const seg = await make('GPU').catch(() => make('CPU'));
        if (this.dead) return seg.close();
        this.seg = seg;
        this.segState = 'ready';
      })
      .catch((err) => {
        console.warn('[pod] segmenter unavailable', err);
        this.segState = 'error';
      })
      .finally(() => this.emitStatus());
  }

  private ensureFace() {
    if (this.faceState !== 'idle') return;
    this.faceState = 'loading';
    this.emitStatus();
    this.vision()
      .then(async ({ mp, fileset }) => {
        const make = (delegate: 'GPU' | 'CPU') =>
          mp.FaceDetector.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: '/models/blaze_face_short_range.tflite', delegate },
            runningMode: 'VIDEO',
          });
        const face = await make('GPU').catch(() => make('CPU'));
        if (this.dead) return face.close();
        this.face = face;
        this.faceState = 'ready';
      })
      .catch((err) => {
        console.warn('[pod] face detector unavailable', err);
        this.faceState = 'error';
      })
      .finally(() => this.emitStatus());
  }

  // ---- drawing ----

  private paintOff() {
    this.ctx.fillStyle = '#2B1638';
    this.ctx.fillRect(0, 0, W, H);
  }

  /** Source rectangle that fills the 16:9 frame without stretching (crops 4:3 cameras). */
  private crop() {
    const vw = this.video.videoWidth;
    const vh = this.video.videoHeight;
    const scale = Math.max(W / vw, H / vh);
    const sw = W / scale;
    const sh = H / scale;
    return { sx: (vw - sw) / 2, sy: (vh - sh) / 2, sw, sh, vw, vh };
  }

  /**
   * Turns the model's output into the alpha mask used to cut the person out.
   * `background` is the model's "this pixel is background" confidence, 0..1.
   */
  private writeMask(background: Float32Array, mw: number, mh: number) {
    if (!this.maskData || this.maskData.width !== mw || this.maskData.height !== mh) {
      this.maskCanvas.width = mw;
      this.maskCanvas.height = mh;
      this.maskData = this.mctx.createImageData(mw, mh);
      this.maskPrev = null;
    }
    const n = background.length;
    const prev = this.maskPrev ?? (this.maskPrev = new Float32Array(n).fill(-1));
    const px = this.maskData.data;
    for (let i = 0; i < n; i++) {
      let person = 1 - background[i];
      // Blend with the last frame so the outline doesn't shimmer, but lightly
      // enough that the mask keeps up when you move.
      if (prev[i] >= 0) person = prev[i] * MASK_MEMORY + person * (1 - MASK_MEMORY);
      prev[i] = person;
      // A narrow ramp around "probably a person": uncertain pixels are mostly
      // real-room background, and letting them through is what makes a halo.
      const alpha = (person - EDGE_LOW) / (EDGE_HIGH - EDGE_LOW);
      px[i * 4 + 3] = alpha <= 0 ? 0 : alpha >= 1 ? 255 : alpha * alpha * (3 - 2 * alpha) * 255;
    }
    this.mctx.putImageData(this.maskData, 0, 0);
  }

  private tick() {
    if (this.dead) return;
    const started = performance.now();
    const v = this.video;
    if (this.camOn && v.readyState >= 2 && v.videoWidth) {
      try {
        this.render();
      } catch (err) {
        console.warn('[pod] frame skipped', err);
      }
    }
    // Self-scheduling instead of setInterval: on a slow machine a frame can
    // take longer than its slot, and back-to-back frames would starve the rest
    // of the page (including the call's own networking). Always leave a gap.
    const spent = performance.now() - started;
    this.timer = window.setTimeout(() => this.tick(), Math.max(1000 / FPS - spent, 12));
  }

  private render() {
    const { ctx, video: v, settings: s } = this;
    const k = this.crop();
    const now = performance.now();
    this.frameNo++;

    const needSeg = s.bg !== 'none' || s.glow;
    if (needSeg) this.ensureSegmenter();
    if (s.emoji) this.ensureFace();

    let masked = false;
    if (needSeg && this.seg) {
      // The callback runs synchronously; the mask is only valid inside it.
      this.seg.segmentForVideo(v, now, (res) => {
        const m = res.confidenceMasks?.[0];
        if (!m) return;
        this.writeMask(m.getAsFloat32Array(), m.width, m.height);
        masked = true;
      });
    }

    if (!masked && s.bg !== 'none') {
      // Someone who picked a background doesn't want their room on show. Until
      // the model can cut them out (still loading, or unavailable), send a
      // heavy blur of the whole frame rather than the raw camera.
      ctx.filter = 'blur(28px)';
      ctx.drawImage(v, k.sx, k.sy, k.sw, k.sh, -48, -28, W + 96, H + 56);
      ctx.filter = 'none';
    } else if (!masked) {
      ctx.drawImage(v, k.sx, k.sy, k.sw, k.sh, 0, 0, W, H);
    } else {
      // 1. The camera frame, with the glow-up baked in if it's on.
      const f = this.fctx;
      f.drawImage(v, k.sx, k.sy, k.sw, k.sh, 0, 0, W, H);
      if (s.glow) {
        f.globalAlpha = 0.45;
        f.filter = 'blur(5px)';
        f.drawImage(v, k.sx, k.sy, k.sw, k.sh, 0, 0, W, H);
        f.filter = 'none';
        f.globalAlpha = 1;
        f.globalCompositeOperation = 'soft-light';
        f.fillStyle = 'rgba(255,170,130,.3)';
        f.fillRect(0, 0, W, H);
        f.globalCompositeOperation = 'source-over';
      }

      // 2. Cut the person out of that frame with a feathered mask. Because the
      // glow-up lives on this layer only, it never touches the background.
      const p = this.pctx;
      const mw = this.maskCanvas.width;
      const mh = this.maskCanvas.height;
      p.globalCompositeOperation = 'copy';
      p.filter = EDGE_FEATHER;
      p.drawImage(this.maskCanvas, (k.sx / k.vw) * mw, (k.sy / k.vh) * mh, (k.sw / k.vw) * mw, (k.sh / k.vh) * mh, 0, 0, W, H);
      p.filter = 'none';
      p.globalCompositeOperation = 'source-in';
      p.drawImage(this.frame, 0, 0);

      // 3. Background, then the person on top.
      const bg = s.bg === 'upload' ? this.upload : presetCanvas(s.bg);
      if (s.bg === 'blur') {
        ctx.filter = 'blur(14px)';
        // Overscan so the blur doesn't pull transparent edges into the frame.
        ctx.drawImage(v, k.sx, k.sy, k.sw, k.sh, -24, -14, W + 48, H + 28);
        ctx.filter = 'none';
      } else if (bg) {
        ctx.drawImage(bg, 0, 0, W, H);
      } else {
        ctx.drawImage(v, k.sx, k.sy, k.sw, k.sh, 0, 0, W, H);
      }
      ctx.drawImage(this.person, 0, 0);
    }

    if (s.emoji) this.drawEmoji(s.emoji, k, now);
  }

  private drawEmoji(emoji: string, k: ReturnType<EffectsPipeline['crop']>, now: number) {
    if (this.face && this.frameNo % 2 === 0) {
      const box = this.face.detectForVideo(this.video, now).detections[0]?.boundingBox;
      if (box) {
        const scale = W / k.sw;
        const size = Math.max(box.width, box.height) * scale * 1.35;
        const target = {
          x: (box.originX + box.width / 2 - k.sx) * scale,
          y: (box.originY + box.height / 2 - k.sy) * scale - size * 0.06,
          size,
        };
        // Ease toward the new spot so the emoji glides instead of jittering.
        const b = this.faceBox;
        this.faceBox = b
          ? { x: b.x + (target.x - b.x) * 0.55, y: b.y + (target.y - b.y) * 0.55, size: b.size + (target.size - b.size) * 0.35 }
          : target;
      }
    }
    const { ctx } = this;
    if (!this.face) {
      // The cover is a privacy choice: until the detector is running (loading,
      // or unavailable on this device) hide the whole frame behind the emoji.
      this.paintOff();
      ctx.font = `${H * 0.5}px ${EMOJI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(emoji, W / 2, H / 2);
      return;
    }
    // If detection drops out (a turned head), keep covering the last known spot
    // instead of revealing the face.
    if (!this.faceBox) return;
    ctx.font = `${this.faceBox.size}px ${EMOJI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, this.faceBox.x, this.faceBox.y);
  }
}
