const COLORS = ['#FF4F9A', '#FFB3D1', '#C7A6FF', '#FFE27A', '#A9D8FF'];
const DURATION = 1500;

/**
 * One short burst on a throwaway canvas that removes itself. Kept small (60
 * pieces, 1.5s) because the video effects are already using the GPU, and
 * skipped entirely for people who ask for reduced motion.
 */
let active = false;

export function confetti() {
  if (active || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  active = true;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:80';
  const w = (canvas.width = innerWidth);
  const h = (canvas.height = innerHeight);
  document.body.append(canvas);
  const ctx = canvas.getContext('2d')!;

  const bits = Array.from({ length: 60 }, (_, i) => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
    const speed = 6 + Math.random() * 9;
    return {
      x: w / 2,
      y: h * 0.4,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 6 + Math.random() * 7,
      spin: Math.random() * 6,
      color: COLORS[i % COLORS.length],
      round: i % 3 === 0,
    };
  });

  const start = performance.now();
  const step = (now: number) => {
    const t = (now - start) / DURATION;
    if (t >= 1) {
      active = false;
      return canvas.remove();
    }
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = t < 0.7 ? 1 : (1 - t) / 0.3;
    for (const b of bits) {
      b.x += b.vx;
      b.y += b.vy;
      b.vy += 0.32;
      b.vx *= 0.99;
      b.spin += 0.2;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.spin);
      ctx.fillStyle = b.color;
      if (b.round) {
        ctx.beginPath();
        ctx.arc(0, 0, b.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2);
      }
      ctx.restore();
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
