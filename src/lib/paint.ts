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
  pad: number;
};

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

  return { body, streaks, dots, texture, pad };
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
