import { mix, type Img, type PixelFn, type Px } from './lib/pixels.ts';
import { image, sheet } from './lib/assets.ts';
import { bayer, beside, noise, segDist } from './lib/shapes.ts';
import { DUSK_SNOW, OUTLINE, SNOW } from './palette.ts';
import { PUZZLE, TRACKS, TRACK_REACH, type Print, type TrackKind } from '../../src/puzzle.ts';

const GROUND = { lit: DUSK_SNOW.lit, mid: 0xc8c0ea, shade: 0xb2aadc };
const DENT = { deep: 0x7a72b0, floor: 0x948cc6, rim: 0xeee8ff };
const COVER = { lit: SNOW.lit, mid: 0xe6e4f8, shade: 0xccc6ec, glint: 0xffffff };
const BARK = { lit: 0xa87444, mid: 0x6e4628, dark: 0x45281a, fleck: 0x56341e, bud: 0x9a5a34 };
const NEEDLE = { lit: 0x5aac74, mid: 0x2f7048, dark: 0x1c4c34, tip: 0x84cc8c };
const CONE = { lit: 0xc08850, mid: 0x86522a, dark: 0x4a2814, gap: 0x2e180e, tip: 0xdca666 };
const SNOWY = { lit: 0xffffff, mid: COVER.mid };
const SHADOW = 0xb0a8d8;
const GOLD = { lit: 0xfff0a0, mid: 0xffd35a, dark: 0xc8902a };

/** smooth noise, 0 to 1, in cells `s` px wide */
const smooth = (x: number, y: number, s: number, salt = 0) => {
  const gx = Math.floor(x / s), gy = Math.floor(y / s), fx = x / s - gx, fy = y / s - gy, e = (t: number) => t * t * (3 - 2 * t);
  const n = (i: number, j: number) => noise(gx + i + salt * 131, gy + j);
  return (n(0, 0) * (1 - e(fx)) + n(1, 0) * e(fx)) * (1 - e(fy)) + (n(0, 1) * (1 - e(fx)) + n(1, 1) * e(fx)) * e(fy);
};

/** the cat's paw, its toes in front */
const CAT_PAW = [
  '...##..##...',
  '...##..##...',
  '...##..##...',
  '##........##',
  '##........##',
  '##..####..##',
  '...######...',
  '...######...',
  '...######...',
  '...##..##...',
];

/** whether one print presses the snow at (px, py), from its row's middle */
function presses(p: Print, px: number, py: number): boolean {
  const c = Math.cos(-p.dir), s = Math.sin(-p.dir), u = (px - p.x) * c - (py - p.y) * s, v = (px - p.x) * s + (py - p.y) * c;
  switch (p.kind) {
    case 'cat': return CAT_PAW[CAT_PAW.length / 2 - 1 - Math.floor(u)]?.[CAT_PAW[0].length / 2 + Math.floor(v)] === '#';
    case 'rabbitHind': return u ** 2 / 30 + v ** 2 / 5 <= 1;
    case 'rabbitFront': return u ** 2 / 5.5 + v ** 2 / 4.5 <= 1;
    case 'bird': return [-0.6, 0, 0.6].some(a => segDist(u, v, 0, 0, Math.cos(a) * 6.5, Math.sin(a) * 6.5) < 0.85) || segDist(u, v, 0, 0, -3.2, 0) < 0.8;
  }
}

/** Lit from the top left: a dent's far wall catches the light. */
function track(kind: TrackKind): PixelFn {
  const prints = TRACKS[kind];
  const pressed = (px: number, py: number) => prints.some(p => Math.abs(p.x - px) < 9 && Math.abs(p.y - py) < 9 && presses(p, px, py));
  return (x, y) => {
    const px = x + 0.5, py = y + 0.5 - TRACK_REACH;
    if (pressed(px, py)) return !pressed(px + 1, py + 1) ? DENT.floor : !pressed(px - 1, py - 1) ? DENT.deep : mix(DENT.deep, DENT.floor, 0.5);
    return pressed(px - 1, py - 1) ? DENT.rim : null;
  };
}

type Shade = { lit: number; mid: number; dark: number };
const lit = (inside: (x: number, y: number) => boolean, x: number, y: number, c: Shade) =>
  !inside(x, y - 1) || !inside(x - 1, y) ? c.lit : !inside(x, y + 1) || !inside(x + 1, y) ? c.dark : c.mid;

/** a stem through `pts`, `r0` px thick at its start and `r1` at its end: how far off its middle, in its radius there (inside below 1) */
function stem(pts: [number, number][], r0: number, r1: number): (x: number, y: number) => number {
  const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), total = lens.reduce((a, b) => a + b, 0);
  return (x, y) => {
    let best = Infinity, done = 0;
    pts.slice(1).forEach((p, i) => {
      const a = pts[i], dx = p[0] - a[0], dy = p[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
      best = Math.min(best, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) / (r0 + (r1 - r0) * ((done + t * lens[i]) / total)));
      done += lens[i];
    });
    return best;
  };
}

function sprig(): PixelFn {
  const main: [number, number][] = [[2, 13], [11, 10.5], [21, 8.2], [31, 5]], shoot: [number, number][] = [[14, 10], [18, 13], [22, 15.5]];
  const needles: { a: [number, number]; b: [number, number]; side: number }[] = [];
  const along = (pts: [number, number][], from: number, len: number, spacing: number) => {
    for (let s = from; s < 1; s += spacing) {
      const seg = Math.min(pts.length - 2, Math.floor(s * (pts.length - 1))), f = s * (pts.length - 1) - seg, a = pts[seg], b = pts[seg + 1];
      const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, dir = Math.atan2(b[1] - a[1], b[0] - a[0]), l = len * (1 - 0.45 * s);
      for (const side of [-1, 1]) {
        const ang = dir + side * 0.95;
        needles.push({ a: [x, y], b: [x + Math.cos(ang) * l, y + Math.sin(ang) * l], side });
      }
    }
  };
  along(main, 0.04, 6.5, 0.075);
  along(shoot, 0.12, 4.2, 0.2);
  const mainD = stem(main, 0.9, 0.5), shootD = stem(shoot, 0.6, 0.45);
  const isStem = (x: number, y: number) => mainD(x, y) < 1 || shootD(x, y) < 1;
  const needleAt = (x: number, y: number) => needles.findIndex(n => segDist(x, y, n.a[0], n.a[1], n.b[0], n.b[1]) < 0.5);
  const inside = (x: number, y: number) => isStem(x + 0.5, y + 0.5) || needleAt(x + 0.5, y + 0.5) >= 0;
  return (x, y) => {
    const px = x + 0.5, py = y + 0.5;
    if (isStem(px, py)) return !isStem(px, py - 1) ? BARK.lit : BARK.mid;
    const i = needleAt(px, py);
    if (i < 0) return null;
    const n = needles[i];
    if (!inside(x, y - 1) && n.side < 0 && noise(x, y) > 0.45 && x > 5 && x < 28) return SNOWY.lit;
    if (Math.hypot(px - n.b[0], py - n.b[1]) < 1) return NEEDLE.tip;
    return n.side < 0 ? (i % 4 === 0 ? NEEDLE.mid : NEEDLE.lit) : i % 4 === 1 ? NEEDLE.dark : NEEDLE.mid;
  };
}

function branch(): PixelFn {
  const parts = [stem([[2, 12], [12, 9.8], [22, 7.6], [30, 5]], 1.7, 0.8), stem([[15, 9.2], [19, 5], [24, 1.8]], 1.1, 0.5), stem([[21, 7.8], [24, 10], [27, 12.6]], 0.8, 0.45)];
  const wood = (x: number, y: number) => parts.some(d => d(x + 0.5, y + 0.5) < 1);
  return (x, y) => {
    if (wood(x, y)) {
      if ((x === 8 && wood(x, y - 1) && wood(x, y + 1)) || (x === 9 && y === 10)) return BARK.dark;
      const c = lit(wood, x, y, BARK);
      return c === BARK.mid && noise(x * 2, y) > 0.78 ? BARK.fleck : c;
    }
    // snow on its top, from its base to past the fork
    if (x >= 5 && x <= 21 && wood(x, y + 1)) return SNOWY.lit;
    if (x >= 7 && x <= 18 && wood(x, y + 2) && noise(x, 3) > 0.35) return SNOWY.mid;
    for (const [bx, by] of [[24, 1], [27, 12], [30, 4]]) if (Math.hypot(x - bx, y - by) < 0.8) return BARK.bud;
    return null;
  };
}

function cone(): PixelFn {
  const scales: [number, number][] = [];
  for (let j = 0; j < 7; j++) for (let i = -2; i <= 2; i++) scales.push([7 + i * 3.6 + (j % 2) * 1.8, 2.6 + j * 2.4]);
  const width = (y: number) => 6 * Math.sin(Math.PI * Math.min(1, Math.max(0, (y - 0.5) / 17.5))) ** 0.6;
  const body = (x: number, y: number) => Math.abs(x + 0.5 - 7) < width(y + 0.5) && y >= 1 && y <= 17;
  const far = (px: number, py: number, [cx, cy]: [number, number]) => Math.hypot((px - cx) / 1.8, (py - cy) / 1.2);
  return (x, y) => {
    const px = x + 0.5, py = y + 0.5;
    if (!body(x, y)) return y === 18 && (x === 6 || x === 7) ? BARK.dark : null;
    if (y <= 3 && !body(x, y - 1)) return SNOWY.lit;
    if (y <= 2) return SNOWY.mid;
    const ds = scales.map(c => far(px, py, c)).sort((a, b) => a - b);
    if (ds[1] - ds[0] < 0.22) return CONE.gap;
    const [cx, cy] = scales.reduce((m, c) => (far(px, py, c) < far(px, py, m) ? c : m));
    if (py > cy + 0.6 && Math.abs(px - cx) < 1.2) return CONE.tip;
    if (px < 7 && !body(x - 1, y)) return CONE.lit;
    if (px > 7 && !body(x + 1, y)) return CONE.dark;
    return py > cy ? CONE.lit : px > cx ? CONE.dark : CONE.mid;
  };
}

/** as wide as the brush, ticks at four sides; tighter while brushing */
const ring = (brushing: boolean): PixelFn => (x, y) => {
  const dx = x - 8, dy = y - 8, d = Math.hypot(dx, dy), r = brushing ? 5 : 6;
  if (d >= r - 0.6 && d < r + 0.6) return dx + dy < -2 ? GOLD.lit : dx + dy > 3 ? GOLD.dark : GOLD.mid;
  if ((dx === 0 || dy === 0) && d >= r + 1 && d <= r + (brushing ? 2 : 2.6)) return GOLD.mid;
  return dx === 0 && dy === 0 ? 0xffffff : null;
};

/** `fn` drawn `w`x`h` and outlined on its four sides, its shadow cast down and right onto the snow: the image is 2 px bigger, 4 with the shadow */
function onSnow(w: number, h: number, fn: PixelFn, shadow: boolean): [number, number, PixelFn] {
  const W = w + (shadow ? 4 : 2), H = h + (shadow ? 4 : 2), px: Px[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px.push(x >= 1 && y >= 1 && x <= w && y <= h ? fn(x - 1, y - 1) : null);
  const get = (a: Px[], x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? null : a[y * W + x]);
  const edged = px.map((c, i) => (c === null && beside((x, y) => get(px, x, y) !== null, i % W, Math.floor(i / W)) ? OUTLINE : c));
  const cast = edged.map((c, i) => (c === null && shadow && [1, 2].some(d => get(edged, (i % W) - d, Math.floor(i / W) - d) !== null) ? SHADOW : c));
  return [W, H, (x, y) => cast[y * W + x]];
}

export function makePuzzle(out: Img[]): void {
  image(out, 'puzzle.ground', PUZZLE.w, PUZZLE.h, (x, y) => {
    const n = smooth(x, y, 14);
    return n > 0.68 && bayer(x, y) < (n - 0.68) * 4 ? GROUND.lit : n < 0.34 && bayer(x, y) < (0.34 - n) * 4 ? GROUND.shade : GROUND.mid;
  });
  image(out, 'puzzle.track_cat', PUZZLE.w, TRACK_REACH * 2, track('cat'));
  image(out, 'puzzle.track_rabbit', PUZZLE.w, TRACK_REACH * 2, track('rabbit'));
  image(out, 'puzzle.track_bird', PUZZLE.w, TRACK_REACH * 2, track('bird'));
  image(out, 'puzzle.snow', PUZZLE.w, PUZZLE.h, (x, y) => {
    const drift = smooth(x, y, 20, 7);
    if (noise(x * 3 + 1, y * 5 + 2) > 0.993) return COVER.glint;
    return drift > 0.62 && bayer(x, y) < (drift - 0.62) * 5 ? COVER.lit : drift < 0.38 && bayer(x, y) < (0.38 - drift) * 4 ? COVER.shade : COVER.mid;
  });
  image(out, 'puzzle.sprig', ...onSnow(34, 18, sprig(), true));
  image(out, 'puzzle.branch', ...onSnow(32, 16, branch(), true));
  image(out, 'puzzle.cone', ...onSnow(14, 19, cone(), true));
  sheet(out, 'puzzle.pointer', [false, true].map(brushing => onSnow(17, 17, ring(brushing), false)[2]));
}
