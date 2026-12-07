// Preset virtual backgrounds, painted with canvas instead of shipped as image
// files: zero downloads, crisp at any size, and easy to tweak. Each one keeps
// its detail toward the edges because the person covers the middle.

export const BG_W = 960;
export const BG_H = 540;
const W = BG_W;
const H = BG_H;

export const PRESETS = [
  { id: 'cotton-candy', label: 'Cotton candy' },
  { id: 'lilac-haze', label: 'Lilac haze' },
  { id: 'peach-milk', label: 'Peach milk' },
  { id: 'bedroom', label: 'Fairy-light bedroom' },
  { id: 'diner', label: 'Retro pink diner' },
  { id: 'bookshelf', label: 'Bookshelf and plants' },
  { id: 'sunset', label: 'Dreamy sunset' },
  { id: 'bokeh', label: 'Sparkly bokeh' },
  { id: 'studio', label: 'Pink recording studio' },
] as const;

type Ctx = CanvasRenderingContext2D;
type Rand = () => number;

/** Seeded so a background looks identical on every frame and every machine. */
function seeded(seed: number): Rand {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

function linear(c: Ctx, x0: number, y0: number, x1: number, y1: number, stops: string[]) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}

function glow(c: Ctx, x: number, y: number, r: number, rgb: string, alpha: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
}

function sparkle(c: Ctx, x: number, y: number, r: number, fill: string) {
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x, y, x + r, y);
  c.quadraticCurveTo(x, y, x, y + r);
  c.quadraticCurveTo(x, y, x - r, y);
  c.quadraticCurveTo(x, y, x, y - r);
  c.fillStyle = fill;
  c.fill();
}

function plant(c: Ctx, x: number, base: number, size: number, pot: string) {
  c.fillStyle = '#5FA777';
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.33;
    c.save();
    c.translate(x, base - size * 0.45);
    c.rotate(a + Math.PI / 2);
    c.beginPath();
    c.ellipse(0, -size * 0.45, size * 0.13, size * 0.45, 0, 0, Math.PI * 2);
    c.fillStyle = i % 2 ? '#5FA777' : '#7DC293';
    c.fill();
    c.restore();
  }
  c.beginPath();
  c.moveTo(x - size * 0.3, base - size * 0.5);
  c.lineTo(x + size * 0.3, base - size * 0.5);
  c.lineTo(x + size * 0.22, base);
  c.lineTo(x - size * 0.22, base);
  c.closePath();
  c.fillStyle = pot;
  c.fill();
}

const PAINTERS: Record<string, (c: Ctx, r: Rand) => void> = {
  'cotton-candy': (c) => linear(c, 0, 0, W, H, ['#FFB3D1', '#C7A6FF', '#A9D8FF']),

  'lilac-haze': (c) => {
    c.fillStyle = '#F6EEFF';
    c.fillRect(0, 0, W, H);
    glow(c, 160, 120, 420, '199,166,255', 0.85);
    glow(c, 820, 150, 380, '255,179,209', 0.8);
    glow(c, 520, 520, 460, '169,216,255', 0.7);
    glow(c, 120, 480, 300, '255,226,122', 0.45);
  },

  'peach-milk': (c) => {
    linear(c, 0, 0, 0, H, ['#FFE27A', '#FFC7A6', '#FFB3D1']);
    glow(c, 760, 110, 360, '255,255,255', 0.55);
  },

  bedroom: (c) => {
    linear(c, 0, 0, 0, H, ['#4A2C5E', '#7B4B86', '#9A5F93']);
    // Window with a night sky, top left.
    rr(c, 60, 70, 210, 250, 26, '#F3D9EA');
    const sky = c.createLinearGradient(0, 84, 0, 306);
    sky.addColorStop(0, '#2A1A4A');
    sky.addColorStop(1, '#6B4A9A');
    rr(c, 74, 84, 182, 222, 16, '#2A1A4A');
    c.fillStyle = sky;
    c.fillRect(74, 96, 182, 198);
    c.beginPath();
    c.arc(200, 140, 24, 0, Math.PI * 2);
    c.fillStyle = '#FFF3C4';
    c.fill();
    sparkle(c, 110, 130, 7, '#fff');
    sparkle(c, 150, 220, 5, '#fff');
    sparkle(c, 225, 250, 6, '#fff');
    c.fillStyle = '#F3D9EA';
    c.fillRect(160, 84, 8, 222);
    // Bed, bottom right.
    rr(c, 620, 330, 340, 230, 60, '#E89AC0');
    rr(c, 600, 430, 380, 140, 30, '#FFF5F8');
    c.beginPath();
    c.ellipse(730, 420, 80, 34, -0.1, 0, Math.PI * 2);
    c.fillStyle = '#FFD6E8';
    c.fill();
    c.beginPath();
    c.ellipse(870, 428, 70, 30, 0.12, 0, Math.PI * 2);
    c.fillStyle = '#E3D0FF';
    c.fill();
    rr(c, 600, 470, 380, 100, 20, '#C7A6FF');
    // Nightstand lamp, bottom left.
    glow(c, 130, 400, 220, '255,226,122', 0.5);
    rr(c, 60, 470, 150, 90, 14, '#B7789F');
    c.beginPath();
    c.moveTo(100, 420);
    c.lineTo(160, 420);
    c.lineTo(176, 468);
    c.lineTo(84, 468);
    c.closePath();
    c.fillStyle = '#FFE9A8';
    c.fill();
    // Two strings of fairy lights.
    for (const [y, sag, n] of [[26, 70, 15], [10, 46, 12]] as const) {
      c.beginPath();
      c.moveTo(-10, y);
      c.quadraticCurveTo(W / 2, y + sag * 2, W + 10, y);
      c.strokeStyle = 'rgba(255,245,248,.55)';
      c.lineWidth = 2;
      c.stroke();
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const x = t * W;
        const by = y + 2 * sag * 2 * t * (1 - t) + 8;
        glow(c, x, by, 30, '255,233,168', 0.75);
        c.beginPath();
        c.arc(x, by, 5, 0, Math.PI * 2);
        c.fillStyle = '#FFF8DC';
        c.fill();
      }
    }
  },

  diner: (c) => {
    c.fillStyle = '#FFC9DF';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#FF8FBF';
    c.fillRect(0, 250, W, 200);
    c.fillStyle = '#FFF5F8';
    c.fillRect(0, 236, W, 14);
    c.fillStyle = '#A9D8FF';
    c.fillRect(0, 222, W, 14);
    // Checkerboard floor.
    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < 20; x++) {
        c.fillStyle = (x + y) % 2 ? '#FFF5F8' : '#F0619F';
        c.fillRect(x * 48, 450 + y * 30, 48, 30);
      }
    }
    // Booths either side.
    for (const x of [-40, 730]) {
      rr(c, x, 250, 270, 220, 40, '#E84A8A');
      c.strokeStyle = 'rgba(255,255,255,.4)';
      c.lineWidth = 4;
      for (let i = 1; i < 5; i++) {
        c.beginPath();
        c.moveTo(x + i * 54, 266);
        c.lineTo(x + i * 54, 400);
        c.stroke();
      }
      rr(c, x - 10, 400, 290, 60, 24, '#C93574');
    }
    // Pendant lamps.
    for (const x of [200, 480, 760]) {
      c.fillStyle = '#B8477F';
      c.fillRect(x - 2, 0, 4, 70);
      glow(c, x, 110, 130, '255,244,200', 0.6);
      c.beginPath();
      c.arc(x, 96, 44, Math.PI, 0);
      c.closePath();
      c.fillStyle = '#FFF5F8';
      c.fill();
    }
    // Neon heart.
    c.save();
    c.translate(110, 130);
    c.shadowColor = '#FF4F9A';
    c.shadowBlur = 24;
    c.strokeStyle = '#FFF5F8';
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(0, 30);
    c.bezierCurveTo(-60, -10, -30, -55, 0, -24);
    c.bezierCurveTo(30, -55, 60, -10, 0, 30);
    c.stroke();
    c.restore();
  },

  bookshelf: (c, r) => {
    c.fillStyle = '#F6E4EF';
    c.fillRect(0, 0, W, H);
    const books = ['#FF4F9A', '#FFB3D1', '#C7A6FF', '#FFE27A', '#A9D8FF', '#8E5BA8', '#F28FB5', '#7FB9E6', '#FFF5F8'];
    const pots = ['#E58AAE', '#C7A6FF', '#FFE27A'];
    for (let shelf = 0; shelf < 3; shelf++) {
      const base = 170 + shelf * 180;
      let x = 20;
      while (x < W - 30) {
        if (r() < 0.14) {
          const size = 80 + r() * 40;
          plant(c, x + size / 2, base, size, pots[Math.floor(r() * pots.length)]);
          x += size + 14;
          continue;
        }
        const bw = 18 + r() * 26;
        const bh = 90 + r() * 60;
        rr(c, x, base - bh, bw, bh, 4, books[Math.floor(r() * books.length)]);
        c.fillStyle = 'rgba(59,31,63,.18)';
        c.fillRect(x + 4, base - bh + 14, bw - 8, 5);
        x += bw + 3;
      }
      c.fillStyle = '#D29BC0';
      c.fillRect(0, base, W, 16);
      c.fillStyle = 'rgba(59,31,63,.08)';
      c.fillRect(0, base + 16, W, 10);
    }
  },

  sunset: (c) => {
    linear(c, 0, 0, 0, H, ['#6C4AB6', '#C86FC9', '#FF8FBF', '#FFD27A']);
    glow(c, W / 2, 380, 340, '255,244,200', 0.8);
    c.beginPath();
    c.arc(W / 2, 390, 90, 0, Math.PI * 2);
    c.fillStyle = '#FFF3C4';
    c.fill();
    c.fillStyle = 'rgba(255,214,232,.6)';
    for (const [x, y, s] of [[150, 110, 1], [700, 80, 1.2], [820, 200, 0.8], [90, 250, 0.7]] as const) {
      for (const [dx, dy, rx] of [[0, 0, 70], [60, -14, 54], [-56, 8, 46], [110, 6, 40]] as const) {
        c.beginPath();
        c.ellipse(x + dx * s, y + dy * s, rx * s, 22 * s, 0, 0, Math.PI * 2);
        c.fill();
      }
    }
    for (const [y, amp, fill] of [[420, 40, '#9A4FA0'], [460, 30, '#6E3384'], [500, 22, '#4B2263']] as const) {
      c.beginPath();
      c.moveTo(0, H);
      for (let x = 0; x <= W; x += 20) c.lineTo(x, y + Math.sin(x / 110 + y) * amp);
      c.lineTo(W, H);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    }
  },

  bokeh: (c, r) => {
    linear(c, 0, 0, W, H, ['#3B1F3F', '#8A2F6B', '#D4508F']);
    const tints = ['255,179,209', '255,226,122', '199,166,255', '255,255,255', '255,79,154'];
    for (let i = 0; i < 70; i++) {
      glow(c, r() * W, r() * H, 18 + r() * 60, tints[Math.floor(r() * tints.length)], 0.18 + r() * 0.3);
    }
    for (let i = 0; i < 26; i++) sparkle(c, r() * W, r() * H, 4 + r() * 9, 'rgba(255,255,255,.9)');
  },

  studio: (c) => {
    linear(c, 0, 0, 0, H, ['#43183F', '#7A2C63']);
    // Acoustic foam tiles.
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 13; x++) {
        const px = x * 76 - 14;
        const py = y * 76 - 20;
        rr(c, px, py, 70, 70, 10, (x + y) % 2 ? '#B93F7A' : '#D2588F');
        c.strokeStyle = 'rgba(255,255,255,.14)';
        c.lineWidth = 3;
        c.beginPath();
        if ((x + y) % 2) {
          for (let i = 1; i < 4; i++) {
            c.moveTo(px + 8, py + i * 17.5);
            c.lineTo(px + 62, py + i * 17.5);
          }
        } else {
          for (let i = 1; i < 4; i++) {
            c.moveTo(px + i * 17.5, py + 8);
            c.lineTo(px + i * 17.5, py + 62);
          }
        }
        c.stroke();
      }
    }
    c.fillStyle = 'rgba(31,18,38,.35)';
    c.fillRect(0, 0, W, H);
    glow(c, 140, 520, 380, '255,79,154', 0.5);
    glow(c, 840, 500, 340, '199,166,255', 0.45);
    // Neon ON AIR sign, top right.
    c.save();
    c.shadowColor = '#FF4F9A';
    c.shadowBlur = 28;
    c.strokeStyle = '#FFD6E8';
    c.lineWidth = 6;
    c.beginPath();
    c.roundRect(700, 50, 210, 84, 22);
    c.stroke();
    c.fillStyle = '#FFF5F8';
    c.font = '800 44px "Arial Rounded MT Bold", "Segoe UI", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('ON AIR', 805, 95);
    c.restore();
    // Shelf with a plant, left.
    c.fillStyle = '#F0A9CB';
    c.fillRect(40, 210, 190, 12);
    plant(c, 90, 210, 90, '#FFE27A');
    rr(c, 150, 150, 26, 60, 4, '#C7A6FF');
    rr(c, 180, 164, 22, 46, 4, '#FFB3D1');
  },
};

const cache = new Map<string, HTMLCanvasElement>();

export function presetCanvas(id: string): HTMLCanvasElement | null {
  const paint = PAINTERS[id];
  if (!paint) return null;
  let canvas = cache.get(id);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    paint(canvas.getContext('2d')!, seeded(id.length * 7919));
    cache.set(id, canvas);
  }
  return canvas;
}

/** Small data URL for the picker buttons. */
export function thumbnail(source: CanvasImageSource): string {
  const t = document.createElement('canvas');
  t.width = 192;
  t.height = 108;
  t.getContext('2d')!.drawImage(source, 0, 0, t.width, t.height);
  return t.toDataURL('image/jpeg', 0.8);
}

/** Fits an uploaded picture to the frame, cropping rather than stretching. */
export async function uploadToCanvas(file: File): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const scale = Math.max(W / bmp.width, H / bmp.height);
  const w = bmp.width * scale;
  const h = bmp.height * scale;
  canvas.getContext('2d')!.drawImage(bmp, (W - w) / 2, (H - h) / 2, w, h);
  bmp.close();
  return canvas;
}
