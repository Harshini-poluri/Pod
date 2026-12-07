// "On air": records one combined video of the whole room, entirely in the
// browser of whoever pressed record. Tiles are redrawn onto a canvas grid and
// everyone's audio is mixed into a single track.

import { audioCtx } from './audio';

export interface RecTile {
  video: HTMLVideoElement | null;
  name: string;
  camOn: boolean;
}

const W = 1280;
const H = 720;
const GAP = 18;
const BORDERS = ['#FFB3D1', '#C7A6FF', '#FFE27A', '#A9D8FF'];

export class PodRecorder {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx = this.canvas.getContext('2d', { alpha: false })!;
  private readonly dest = audioCtx().createMediaStreamDestination();
  private readonly sources = new Map<string, MediaStreamAudioSourceNode>();
  private readonly chunks: Blob[] = [];
  private readonly rec: MediaRecorder;
  private readonly timer: number;
  private frame = 0;

  constructor(
    private readonly getTiles: () => RecTile[],
    private readonly getStreams: () => MediaStream[],
  ) {
    this.canvas.width = W;
    this.canvas.height = H;
    this.draw();
    const out = new MediaStream([...this.canvas.captureStream(30).getVideoTracks(), ...this.dest.stream.getAudioTracks()]);
    const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((m) =>
      MediaRecorder.isTypeSupported(m),
    );
    this.rec = new MediaRecorder(out, mime ? { mimeType: mime, videoBitsPerSecond: 4_000_000 } : undefined);
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.rec.start(1000);
    this.timer = window.setInterval(() => this.draw(), 1000 / 30);
  }

  stop(): Promise<Blob> {
    clearInterval(this.timer);
    return new Promise((resolve) => {
      this.rec.onstop = () => {
        for (const s of this.sources.values()) s.disconnect();
        this.sources.clear();
        for (const t of this.rec.stream.getTracks()) t.stop();
        resolve(new Blob(this.chunks, { type: this.rec.mimeType || 'video/webm' }));
      };
      if (this.rec.state === 'inactive') this.rec.onstop(new Event('stop'));
      else this.rec.stop();
    });
  }

  /** Picks up people who join (or whose mic arrives) mid-recording. */
  private syncAudio() {
    const live = new Set<string>();
    for (const stream of this.getStreams()) {
      if (stream.getAudioTracks().length === 0) continue;
      const key = stream.id + ':' + stream.getAudioTracks()[0].id;
      live.add(key);
      if (!this.sources.has(key)) {
        const src = audioCtx().createMediaStreamSource(stream);
        src.connect(this.dest);
        this.sources.set(key, src);
      }
    }
    for (const [key, src] of this.sources) {
      if (!live.has(key)) {
        src.disconnect();
        this.sources.delete(key);
      }
    }
  }

  private draw() {
    if (this.frame++ % 30 === 0) this.syncAudio();
    const { ctx } = this;
    ctx.fillStyle = '#FFF1F5';
    ctx.fillRect(0, 0, W, H);

    const tiles = this.getTiles();
    const n = Math.max(tiles.length, 1);
    const cols = n === 1 ? 1 : n <= 4 ? 2 : n <= 6 ? 3 : 4;
    const rows = Math.ceil(n / cols);
    // Largest 16:9 cell that fits the grid.
    const cw = Math.min((W - GAP * (cols + 1)) / cols, (((H - GAP * (rows + 1)) / rows) * 16) / 9);
    const ch = (cw * 9) / 16;
    const top = (H - rows * ch - (rows - 1) * GAP) / 2;

    tiles.forEach((tile, i) => {
      const row = Math.floor(i / cols);
      const inRow = Math.min(cols, n - row * cols);
      const left = (W - inRow * cw - (inRow - 1) * GAP) / 2;
      const x = left + (i % cols) * (cw + GAP);
      const y = top + row * (ch + GAP);
      const radius = Math.min(28, cw / 10);

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, cw, ch, radius);
      ctx.clip();
      ctx.fillStyle = '#2B1638';
      ctx.fillRect(x, y, cw, ch);
      const v = tile.video;
      if (tile.camOn && v && v.readyState >= 2 && v.videoWidth) {
        const scale = Math.max(cw / v.videoWidth, ch / v.videoHeight);
        const sw = cw / scale;
        const sh = ch / scale;
        ctx.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, x, y, cw, ch);
      } else {
        ctx.fillStyle = '#FFB3D1';
        ctx.beginPath();
        ctx.arc(x + cw / 2, y + ch / 2, ch * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3B1F3F';
        ctx.font = `400 ${ch * 0.22}px "Patrick Hand", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText((tile.name.trim()[0] ?? '?').toUpperCase(), x + cw / 2, y + ch / 2 + ch * 0.015);
      }
      ctx.restore();

      ctx.beginPath();
      ctx.roundRect(x, y, cw, ch, radius);
      ctx.lineWidth = 6;
      ctx.strokeStyle = BORDERS[i % BORDERS.length];
      ctx.stroke();

      // Name sticker.
      const fs = Math.max(14, Math.min(22, cw / 22));
      ctx.font = `400 ${fs}px "Patrick Hand", sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(tile.name).width;
      ctx.beginPath();
      ctx.roundRect(x + 14, y + ch - fs * 1.9 - 12, tw + fs * 1.3, fs * 1.9, fs);
      ctx.fillStyle = '#FFF5F8';
      ctx.fill();
      ctx.fillStyle = '#3B1F3F';
      ctx.fillText(tile.name, x + 14 + fs * 0.65, y + ch - fs * 0.95 - 11);
    });
  }
}

/** `basename` without extension; the extension follows what the browser actually recorded. */
export function downloadBlob(blob: Blob, basename: string) {
  const filename = `${basename}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
