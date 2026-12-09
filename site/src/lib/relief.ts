// Build-time relief map: every topic/service/data section is a hill, contours come from d3-contour.
// Everything here is deterministic: positions derive from a hash of the section id.
import { contours } from 'd3-contour';
import type { Section } from './data';

const GW = 180;
const GH = 64;
const S = 10; // grid unit -> viewBox unit
export const VIEW_W = GW * S;
export const VIEW_H = GH * S;
const LEVELS = 14;

export interface Label { x: number; y: number; fs: number }
export interface Hill {
  id: string; title: string; label: string; count: number; x: number; y: number;
  rings: string[]; wide: Label | null; narrow: Label | null;
}
export interface Level { d: string; index: boolean }
export interface Relief { width: number; height: number; levels: Level[]; hills: Hill[] }

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

type Ring = number[][];
type Poly = Ring[];

function ringPath(r: Ring): string {
  let out = '';
  let px = NaN, py = NaN;
  for (const [gx, gy] of r) {
    const x = Math.round(gx * S), y = Math.round(gy * S);
    if (x === px && y === py) continue;
    out += (out ? 'L' : 'M') + x + ' ' + y;
    px = x; py = y;
  }
  return out + 'Z';
}
const polysPath = (polys: Poly[]) => polys.map((p) => p.map(ringPath).join('')).join('');

function inside(pt: [number, number], r: Ring): boolean {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const inPoly = (pt: [number, number], p: Poly) =>
  inside(pt, p[0]) && !p.slice(1).some((h) => inside(pt, h));

/** Short name for the map: "SaaS - Software as a Service" becomes "SaaS". */
function shortTitle(t: string): string {
  return t.split(' - ')[0].replace(/\s*&\s*/g, ' and ');
}

interface Box { x0: number; x1: number; y0: number; y1: number }

function placeLabels(
  hills: { title: string; count: number; x: number; y: number }[],
  mult: number, max: number,
): (Label | null)[] {
  const order = hills.map((_, i) => i).sort((a, b) => hills[b].count - hills[a].count);
  const placed: Box[] = [];
  const out: (Label | null)[] = hills.map(() => null);
  let n = 0;
  for (const i of order) {
    if (n >= max) break;
    const h = hills[i];
    const fs = (20 + 3.4 * Math.sqrt(h.count)) * mult;
    const w = shortTitle(h.title).length * fs * 0.45;
    const tries: [number, number][] = [[0, 0], [0, -0.95], [0, 0.95], [0.55, -0.5], [-0.55, -0.5], [0.55, 0.6], [-0.55, 0.6], [0, -1.9], [0, 1.9]];
    for (const [ox, oy] of tries) {
      let x = h.x + ox * w;
      const y = h.y + oy * fs;
      x = Math.min(Math.max(x, w / 2 + 16), VIEW_W - w / 2 - 16);
      const box: Box = { x0: x - w / 2 - 10, x1: x + w / 2 + 10, y0: y - fs * 0.85, y1: y + fs * 0.35 };
      if (box.y0 < 8 || box.y1 > VIEW_H - 8) continue;
      if (placed.some((b) => box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0)) continue;
      placed.push(box);
      out[i] = { x: Math.round(x), y: Math.round(y), fs: Math.round(fs * 10) / 10 };
      n++;
      break;
    }
  }
  return out;
}

export function buildRelief(sections: Section[]): Relief {
  const src = sections
    .filter((s) => s.group === 'thematic' || s.group === 'service' || s.group === 'data')
    .map((s) => ({ s, h: hash(s.id) }))
    .sort((a, b) => a.h - b.h);

  // jittered grid, cells filled in hash order
  const n = src.length;
  const mx = 10, my = 13;
  const cols = Math.ceil(Math.sqrt((n * (GW - 2 * mx)) / (GH - 2 * my)));
  const rows = Math.ceil(n / cols);
  const cw = (GW - 2 * mx) / cols, ch = (GH - 2 * my) / rows;
  const peaks = src.map(({ s }, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    const jx = hash(s.id + ':x') - 0.5, jy = hash(s.id + ':y') - 0.5;
    return {
      s,
      x: mx + (c + 0.5 + jx * 0.7) * cw,
      y: my + (r + 0.5 + jy * 0.7) * ch,
      amp: 1 + Math.sqrt(s.count),
      sigma: 2.5 + 0.55 * Math.sqrt(s.count),
    };
  });

  // low-frequency noise: a few fixed sines
  const waves = [0, 1, 2, 3].map((k) => ({
    fx: 0.05 + 0.04 * hash('wx' + k), fy: 0.08 + 0.07 * hash('wy' + k),
    px: hash('px' + k) * 6.28, py: hash('py' + k) * 6.28, a: 0.3,
  }));

  const values = new Float64Array(GW * GH);
  let vmax = 0;
  for (let y = 0; y < GH; y++) {
    for (let x = 0; x < GW; x++) {
      let v = 0.6;
      for (const p of peaks) {
        const dx = x - p.x, dy = y - p.y;
        v += p.amp * Math.exp(-(dx * dx + dy * dy) / (2 * p.sigma * p.sigma));
      }
      for (const w of waves) v += w.a * Math.sin(x * w.fx * 2 + w.px) * Math.sin(y * w.fy * 2 + w.py);
      // fall to zero at the border so contours close inside the sheet
      const edge = Math.min(x, GW - 1 - x, (y) * 1.6, (GH - 1 - y) * 1.6, 6) / 6;
      v *= 0.35 + 0.65 * edge;
      values[y * GW + x] = v;
      if (v > vmax) vmax = v;
    }
  }

  const lo = 1.3, hi = vmax * 0.97;
  const thresholds = Array.from({ length: LEVELS }, (_, i) => lo + ((hi - lo) * i) / (LEVELS - 1));
  const gen = contours().size([GW, GH]).thresholds(thresholds);
  const geoms = gen(values as unknown as number[]) as { coordinates: Poly[] }[];

  const levels: Level[] = geoms.map((g, i) => ({ d: polysPath(g.coordinates), index: i % 5 === 0 })).filter((l) => l.d);

  const labelsIn = peaks.map((p) => ({ title: p.s.title, count: p.s.count, x: p.x * S, y: p.y * S }));
  const wide = placeLabels(labelsIn, 1, 99);
  const narrow = placeLabels(labelsIn, 2.4, 9);

  const hills: Hill[] = peaks.map((p, i) => {
    const pt: [number, number] = [p.x, p.y];
    const rings: string[] = [];
    for (let li = geoms.length - 1; li >= 0 && rings.length < 2; li--) {
      const poly = geoms[li].coordinates.find((q) => inPoly(pt, q));
      if (poly) rings.push(ringPath(poly[0]));
    }
    return {
      id: p.s.id, title: p.s.title, label: shortTitle(p.s.title), count: p.s.count,
      x: Math.round(p.x * S), y: Math.round(p.y * S), rings, wide: wide[i], narrow: narrow[i],
    };
  });

  return { width: VIEW_W, height: VIEW_H, levels, hills };
}
