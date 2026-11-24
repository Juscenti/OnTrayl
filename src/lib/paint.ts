/**
 * Rough paint swatch geometry (pure, no React). Produces SVG data for a horizontal brush stroke
 * that covers a w×h box: a ragged outline (wobble + grain), bristle streaks dragged off the ends,
 * spatter around it and faint brush texture inside. Deterministic for a given seed and size.
 */

export type PaintShape = {
  /** Path for the main paint body, in a coordinate space offset by `pad`. */
  body: string;
  /** Thin dry-brush streaks off the ends (stroked lines). */
  streaks: { d: string; width: number; opacity: number }[];
  /** Spatter dots. */
  dots: { cx: number; cy: number; r: number }[];
  /** Brush texture lines inside the body: light and dark. */
  texture: { d: string; width: number; light: boolean; opacity: number }[];
  /** A trail of footprints across the swatch, pointing the way they walk (degrees, 0 = up). */
  steps: { x: number; y: number; angle: number; left: boolean }[];
  pad: number;
};

/** Footprint parts in local coordinates, pointing up, about 5×10 px. */
export const FOOT = {
  sole: { cx: 0, cy: -1.2, rx: 1.9, ry: 2.7 },
  heel: { cx: 0.15, cy: 3.1, rx: 1.4, ry: 1.65 },
  toes: [
    { cx: -1.45, cy: -4.8, r: 0.62 },
    { cx: -0.4, cy: -5.4, r: 0.7 },
    { cx: 0.75, cy: -5.25, r: 0.62 },
    { cx: 1.65, cy: -4.65, r: 0.52 },
  ],
};

/** Mix a #RRGGBB colour toward black: the footprint ink is a darker shade of the paint. */
export function darken(hex: string, amount = 0.28) {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const ch = (v: number) => Math.round(v * (1 - amount)).toString(16).padStart(2, '0');
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

export const PAINT_PAD = 22;

/** mulberry32 seeded from a string hash. */
export function rng(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (n: number) => Math.round(n * 10) / 10;

export function paintShape(seed: string, w: number, h: number): PaintShape {
  const r = rng(`${seed}|${Math.round(w)}x${Math.round(h)}`);
  const rand = (a: number, b: number) => a + r() * (b - a);
  const pad = PAINT_PAD;
  const x0 = pad;
  const y0 = pad;
  const x1 = pad + w;
  const y1 = pad + h;

  // Low-frequency wobble along each edge (two sines with random phase), plus per-point grain.
  const phases = Array.from({ length: 8 }, () => rand(0, Math.PI * 2));
  const wobble = (t: number, edge: number) =>
    1.8 * Math.sin(t * Math.PI * 2 * 1.3 + phases[edge]) + 1.1 * Math.sin(t * Math.PI * 2 * 3.7 + phases[edge + 4]);

  const pts: [number, number][] = [];
  const step = 3.2;
  // Rounded ends: the brush is loaded in the middle and drags out at both ends.
  const endR = Math.min(h / 2, 16);

  // Top edge, left → right.
  for (let x = x0 + endR; x <= x1 - endR; x += step) {
    const t = (x - x0) / w;
    const out = wobble(t, 0) + rand(-0.9, 1.3) + (r() < 0.06 ? rand(1.5, 4) : 0);
    pts.push([x, y0 - Math.max(-1, out)]);
  }
  // Right end: ragged with bristle spikes.
  addEnd(pts, x1 - endR, (y0 + y1) / 2, endR, h / 2, -Math.PI / 2, Math.PI / 2, rand, r);
  // Bottom edge, right → left.
  for (let x = x1 - endR; x >= x0 + endR; x -= step) {
    const t = (x - x0) / w;
    const out = wobble(t, 1) + rand(-0.9, 1.3) + (r() < 0.06 ? rand(1.5, 4) : 0);
    pts.push([x, y1 + Math.max(-1, out)]);
  }
  // Left end.
  addEnd(pts, x0 + endR, (y0 + y1) / 2, endR, h / 2, Math.PI / 2, (3 * Math.PI) / 2, rand, r);

  const body = `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}Z`;

  // Dry-brush streaks dragged off each end.
  const streaks: PaintShape['streaks'] = [];
  for (const side of [-1, 1] as const) {
    const n = Math.round(rand(3, 6));
    for (let i = 0; i < n; i++) {
      const y = rand(y0 + h * 0.12, y1 - h * 0.12);
      const from = side < 0 ? x0 + endR * rand(0.2, 0.9) : x1 - endR * rand(0.2, 0.9);
      const len = rand(6, 20);
      const to = from + side * (endR + len);
      const bend = rand(-2.5, 2.5);
      streaks.push({
        d: `M${f(from)} ${f(y)}Q${f((from + to) / 2)} ${f(y + bend)} ${f(to)} ${f(y + bend * 1.6)}`,
        width: rand(0.8, 2.6),
        opacity: rand(0.55, 1),
      });
    }
  }

  // Spatter: a cluster near one or two corners plus a few strays.
  const dots: PaintShape['dots'] = [];
  const corners: [number, number][] = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  const picks = [corners[Math.floor(r() * 4)], corners[Math.floor(r() * 4)]];
  for (const [cx, cy] of picks) {
    const n = Math.round(rand(3, 6));
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const d = rand(6, 18);
      dots.push({ cx: f(cx + Math.cos(a) * d), cy: f(cy + Math.sin(a) * d * 0.7), r: f(rand(0.7, 2.4)) });
    }
  }
  for (let i = 0; i < 3; i++) {
    const onTop = r() < 0.5;
    dots.push({ cx: f(rand(x0 + 10, x1 - 10)), cy: f(onTop ? y0 - rand(5, 12) : y1 + rand(5, 12)), r: f(rand(0.6, 1.8)) });
  }

  // Brush texture: long faint horizontal strokes, some lighter, some darker.
  const texture: PaintShape['texture'] = [];
  const lines = Math.round(rand(5, 9));
  for (let i = 0; i < lines; i++) {
    const y = rand(y0 + 3, y1 - 3);
    const a = rand(x0 + 4, x0 + w * 0.45);
    const b = rand(x0 + w * 0.55, x1 - 4);
    const bend = rand(-1.5, 1.5);
    texture.push({
      d: `M${f(a)} ${f(y)}Q${f((a + b) / 2)} ${f(y + bend)} ${f(b)} ${f(y)}`,
      width: rand(0.6, 2.2),
      light: r() < 0.55,
      opacity: rand(0.05, 0.14),
    });
  }

  // Footsteps: a short trail walking in from one end along the bottom band of the paint,
  // clear of the centred label. Alternating left and right feet either side of the line.
  const steps: PaintShape['steps'] = [];
  const dir = r() < 0.5 ? 1 : -1; // walking left→right or right→left
  const stride = rand(11, 13);
  const count = Math.max(4, Math.min(9, Math.round((w * rand(0.32, 0.5)) / stride)));
  const bandY = y1 - Math.max(7, h * 0.16);
  const phase = rand(0, Math.PI * 2);
  const startX = dir > 0 ? x0 + endR * 0.5 + rand(0, 10) : x1 - endR * 0.5 - rand(0, 10);
  for (let i = 0; i < count; i++) {
    const x = startX + dir * i * stride;
    const wobbleY = 1.6 * Math.sin(i * 0.9 + phase);
    const left = i % 2 === 0;
    const side = (left ? -1 : 1) * 2.4 * dir; // left foot on the walker's left
    steps.push({
      x: f(x),
      y: f(bandY + wobbleY + side),
      angle: f(dir * 90 + rand(-8, 8) + (left ? -4 : 4)),
      left,
    });
  }

  return { body, streaks, dots, texture, steps, pad };
}

/** A ragged semicircular end cap with occasional bristle spikes. */
function addEnd(
  pts: [number, number][],
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  from: number,
  to: number,
  rand: (a: number, b: number) => number,
  r: () => number,
) {
  const n = Math.max(10, Math.round(((to - from) * Math.max(rx, ry)) / 2.6));
  for (let i = 1; i < n; i++) {
    const a = from + ((to - from) * i) / n;
    let k = 1 + rand(-0.05, 0.12);
    if (r() < 0.22) k += rand(0.15, 0.6); // bristle spike
    pts.push([cx + Math.cos(a) * (rx + 2) * k, cy + Math.sin(a) * (ry + 1.5) * Math.min(k, 1.15)]);
  }
}
