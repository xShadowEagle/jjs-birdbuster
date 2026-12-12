import { mix, stack, type PixelFn } from './lib/pixels.ts';
import { ell, noise, segDist } from './lib/shapes.ts';
import { LIGHTS, OUTLINE, SNOW } from './palette.ts';

const CX = 31.5;
const PLUSH = { lit: 0xad9ea0, mid: 0x998684, dark: 0x7a6468 };
const SISAL = { lit: 0xb2a39b, mid: 0x9f897e, dark: 0x826c65, wrap: 0x755e5a };
const HOLE = 0x2a1f33, STRING = 0x9a94b8, CAP = 0xb8b8c8;
const BAUBLE = { red: 0xe8405a, gold: 0xffd35a, teal: 0x3ec8bc, lime: 0x9ae05a, silver: 0xd8dee8, blue: 0x5aa4ff, pink: 0xff8ab0 };

/** `body` outlined, then `behind` where both leave it open, so strings stay thin */
const outlined = (body: PixelFn, behind: PixelFn): PixelFn => (x, y) => {
  const c = body(x, y);
  if (c !== null) return c;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (body(x + dx, y + dy) !== null) return OUTLINE;
  return behind(x, y);
};

const sisal = (x0: number, x1: number, y0: number, y1: number): PixelFn => (x, y) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return null;
  const u = x - x0;
  if ((y + Math.floor(u / 2)) % 3 === 0) return u === 0 ? SISAL.mid : SISAL.wrap;
  return u === 0 ? SISAL.lit : u >= x1 - x0 - 1 ? SISAL.dark : SISAL.mid;
};
/** a plush board, rounded, snow dusted on top */
const board = (x0: number, x1: number, y0: number, y1: number): PixelFn => (x, y) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return null;
  if ((x === x0 || x === x1) && (y === y0 || y === y1)) return null;
  if (y === y0) return noise(Math.floor(x / 3), y0) > 0.45 ? SNOW.lit : PLUSH.lit;
  if (y === y1) return PLUSH.dark;
  if (x === x0) return PLUSH.lit;
  if (x === x1) return PLUSH.dark;
  return noise(x, y * 7) > 0.88 ? PLUSH.lit : PLUSH.mid;
};
/** a round bed seen a little from above: a thick rim, the cushion inside, its deep side */
const bed = (cx: number, top: number, rx: number): PixelFn => (x, y) => {
  const px = x + 0.5, py = y + 0.5, c = cx + 0.5;
  if (ell(px, py, c, top + 3, rx - 3.2, 1.8)) return PLUSH.dark;
  if (ell(px, py, c, top + 3.5, rx, 3.5)) return py < top + 2 ? (noise(x, 3) > 0.45 ? SNOW.lit : PLUSH.lit) : px > c + rx - 3 ? PLUSH.dark : PLUSH.mid;
  const half = rx - (py - top - 3.5) * 0.9;
  if (py > top + 3.5 && py < top + 10 && Math.abs(px - c) < half) {
    return py > top + 8.5 ? PLUSH.dark : px > c + half - 1.5 ? PLUSH.dark : px < c - half + 1.2 ? PLUSH.lit : PLUSH.mid;
  }
  return null;
};
/** a plush box with an arched door, and `hoard` peeking out of it */
const condo = (x0: number, x1: number, y0: number, y1: number, hoard: PixelFn): PixelFn => {
  const dx = (x0 + x1 + 1) / 2, rx = (x1 - x0) * 0.26, bottom = y1 - 3, dy = bottom - rx * 1.6;
  const hole = (px: number, py: number, g = 0) => py < bottom + g && (py > dy ? Math.abs(px - dx) < rx + g : ell(px, py, dx, dy, rx + g, rx * 1.1 + g));
  return (x, y) => {
    if (x < x0 || x > x1 || y < y0 || y > y1) return null;
    const h = hoard(x, y);
    if (h !== null) return h;
    const px = x + 0.5, py = y + 0.5;
    if (hole(px, py)) return HOLE;
    if (hole(px, py, 1.1)) return py > bottom - 0.5 ? PLUSH.lit : PLUSH.dark;
    return board(x0, x1, y0, y1)(x, y);
  };
};
/** slung between x0 and x1, its lowest row at y */
const hammock = (x0: number, x1: number, y: number, depth: number): PixelFn => (x, yy) => {
  if (x < x0 || x > x1) return null;
  const s = Math.round(y - depth + depth * Math.sin((Math.PI * (x + 0.5 - x0)) / (x1 - x0 + 1)));
  return yy === s ? PLUSH.lit : yy === s + 1 ? PLUSH.mid : yy === s + 2 && x > x0 + 1 && x < x1 - 1 ? PLUSH.dark : null;
};
/** `bite`: the cat's teeth marks in its side */
const bauble = (bx: number, by: number, c: number, r = 2.6, bite = false): PixelFn => (x, y) => {
  const px = x + 0.5, py = y + 0.5;
  if (Math.abs(px - bx) <= 1 && py > by - r - 1.3 && py <= by - r + 0.2) return CAP;
  if (bite && (ell(px, py, bx + r, by - 0.6, 1.1, 0.9) || ell(px, py, bx + r - 0.4, by + 1.4, 0.9, 0.8))) return null;
  if (Math.hypot(px - bx, py - by) > r) return null;
  if (Math.hypot(px - bx + 1, py - by + 1) < 0.8) return 0xffffff;
  if (px - bx + (py - by) > r * 0.6) return mix(c, 0x000000, 0.35);
  return px - bx + (py - by) < -r * 0.5 ? mix(c, 0xffffff, 0.45) : c;
};
const heap = (list: [number, number, number][]): PixelFn => stack(...list.map(([x, y, c]) => bauble(x, y, c, 2.4)));
const pom = (bx: number, by: number, c: number): PixelFn => (x, y) => {
  const px = x + 0.5, py = y + 0.5, r = 2.6 + 0.5 * Math.sin(Math.atan2(py - by, px - bx) * 5), d = Math.hypot(px - bx, py - by);
  return d > r ? null : d < 1.2 && px < bx ? mix(c, 0xffffff, 0.4) : px - bx + py - by > 1.2 ? mix(c, 0x000000, 0.25) : c;
};
/** [x, y0, y1] each */
const strings = (list: [number, number, number][]): PixelFn => (x, y) =>
  list.some(([sx, y0, y1]) => x === Math.floor(sx) && y >= y0 && y <= y1) ? STRING : null;

type Strand = [number, number][];
/** wound round a post: only the turns in front show */
const spiral = (x0: number, x1: number, y0: number, y1: number, pitch: number): Strand[] => {
  const out: Strand[] = [];
  for (let y = y0; y + pitch / 2 <= y1; y += pitch) out.push([[x0, y], [x1, y + pitch / 2]]);
  return out;
};
/** along a rim, sagging `sag` px every `span` */
const swag = (x0: number, x1: number, y: number, span: number, sag: number): Strand => {
  const out: Strand = [];
  for (let x = x0; x <= x1; x++) out.push([x, Math.round(y + sag * Math.sin((Math.PI * (x - x0)) / span) ** 2)]);
  return out;
};
/** A string of lights on `body` only, a bulb every `step` px; lit from frame 1 on, glowing on what's under it, twinkling. */
function lights(strands: Strand[], step: number, frame: number, body: PixelFn): PixelFn {
  const bulbs: [number, number, number][] = [], wire: [number, number, number, number][] = [];
  for (const path of strands) {
    let walked = step / 2;
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1], [bx, by] = path[i], len = Math.hypot(bx - ax, by - ay);
      wire.push([ax, ay, bx, by]);
      for (let s = 0; s < len; s += 0.5, walked += 0.5) {
        if (walked % step < 0.5) bulbs.push([Math.floor(ax + ((bx - ax) * s) / len), Math.floor(ay + ((by - ay) * s) / len) + 1, bulbs.length]);
      }
    }
  }
  return (x, y) => {
    const under = body(x, y);
    if (under === null) return null;
    for (const [bx, by, n] of bulbs) {
      const k = (n + frame) % 3;
      if (x === bx && y === by) return frame === 0 ? LIGHTS.unlit[k] : (n + frame) % 2 === 1 ? mix(LIGHTS.lit[k], 0xffffff, 0.45) : LIGHTS.lit[k];
      if (frame > 0 && Math.abs(x - bx) + Math.abs(y - by) === 1) return mix(under, LIGHTS.lit[k], 0.6);
    }
    if (frame > 0) for (const [bx, by, n] of bulbs) if (Math.abs(x - bx) === 1 && Math.abs(y - by) === 1) return mix(under, LIGHTS.lit[(n + frame) % 3], 0.3);
    for (const [ax, ay, bx, by] of wire) if (segDist(x + 0.5, y + 0.5, ax + 0.5, ay + 0.5, bx + 0.5, by + 0.5) < 0.5) return LIGHTS.wire;
    return null;
  };
}

const B = BAUBLE;
const BODY = stack(
  bed(CX, 6, 18),
  bauble(16, 26, B.teal), bauble(47, 26, B.red), bauble(44, 43, B.gold), bauble(24, 43, B.lime, 3, true),
  bauble(38.5, 67.5, B.red, 2.4), bauble(43.5, 67.5, B.silver, 2.4), bauble(41, 64.5, B.gold, 2.4), hammock(36, 47, 70, 4),
  pom(57, 64, B.pink), bauble(60, 82, B.blue), bauble(40, 82, B.gold),
  board(21, 49, 34, 38), board(38, 62, 53, 57), board(35, 62, 73, 77),
  condo(3, 23, 50, 70, heap([[11, 67, B.teal], [15.5, 67.5, B.silver]])), condo(3, 23, 71, 90, heap([[10.5, 87.5, B.gold], [15, 87.5, B.red], [12.5, 84.5, B.blue]])),
  board(1, 62, 91, 94),
  sisal(47, 52, 58, 72), sisal(53, 58, 78, 90), sisal(28, 35, 16, 90),
);
const STRINGS = strings([[16, 16, 22], [47, 16, 22], [44, 39, 39], [24, 39, 38], [57, 58, 60], [60, 78, 78], [40, 78, 78], [36, 58, 65], [47, 58, 65]]);
const STRANDS = [swag(16, 47, 13, 10, 1.5), ...spiral(28, 35, 21, 27, 6), swag(22, 48, 36, 9, 1.5), swag(39, 61, 55, 7, 1), swag(36, 61, 75, 8, 1), swag(2, 61, 92, 12, 1)];

/** Frame 0: lights off; 1 and 2: lit, twinkling. */
export const catTree = (frame: number): PixelFn => outlined(stack(lights(STRANDS, 4, frame, BODY), BODY), STRINGS);
