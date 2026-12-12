import { ascii, at, stack, type Img, type PixelFn } from './lib/pixels.ts';
import { bayer, ell, fluffy, noise, segDist, turned } from './lib/shapes.ts';
import { asciiImage, image, sheet } from './lib/assets.ts';
import { CAT_COLORS, DUSK, DUSK_SNOW, FIR, JJ, LIGHTS, OUTLINE, PLUMAGE, SNOW, snowed, type Plumage } from './palette.ts';
import { UI } from '../../src/ui/colors.ts';
import { catTree } from './cattree.ts';
import { RAMP, rampRise } from '../../src/constants.ts';
import { RIVAL_IDS } from '../../src/rivals.ts';
import type { Emote } from '../../src/story/cutscene.ts';

const LOCK = [
  '...........',
  '...sSSSs...',
  '..sS...Ss..',
  '..S.....S..',
  '.LLLLLLLLB.',
  '.LBBBBBBBD.',
  '.LBBkkkBBD.',
  '.LBBkkkBBD.',
  '.LBBBkBBBD.',
  '.LBBBkBBBD.',
  '.DDDDDDDDD.',
  '...........',
];
const lockColors = (p: Plumage) => ({ S: 0xd8dee8, s: 0x8a94a6, L: p.light, B: p.body, D: p.shade2, k: OUTLINE });
const PAPER = { w: UI.text, s: 0xe0d4b4, S: 0xcfc09a, k: 0x7a6a5a };

function cake(frame: number, bitten = false): PixelFn {
  const K = { plate: 0xe8e8f0, plateDark: 0xb8b8c8, ribbonLight: 0x5ac8bc, cream: 0xfff4e0, wick: 0x3a2a2a, flame: 0xffd35a, flameTip: 0xff8a3c, glow: 0xfff4c0, sponge: 0xf6d8a0 };
  const candle = (cx: number, tall: boolean): PixelFn => (x, y) => {
    const top = 6, flame = top - (tall ? 4 : 3);
    if (x !== cx || y < flame || y > 9) return null;
    if (y === flame) return K.flameTip;
    if (y < top - 1) return y === top - 2 && tall ? K.glow : K.flame;
    if (y === top - 1) return K.wick;
    return (y - top) % 2 ? K.cream : JJ.scarf;
  };
  const bite = (x: number, y: number) => bitten && fluffy(x + 0.5, y + 0.5, 24.5, 9.5, 6.4, 6.4, 7, 0.12);
  return stack(
    ...[6, 13, 19].map((cx, i) => candle(cx, (i + frame) % 2 === 0)).map((c, i): PixelFn => (x, y) => (bitten && i === 2 ? null : c(x, y))),
    (x, y) => {
      if (x < 2 || x > 23 || y < 10 || y > 21 || bite(x, y)) return null;
      if (bite(x - 1, y) || bite(x, y - 1) || bite(x + 1, y - 1)) return y === 18 || y === 19 ? K.cream : K.sponge;
      const side = x >= 21;
      if (y === 18 || y === 19) return side ? JJ.scarfDark : y === 18 ? K.ribbonLight : JJ.scarf;
      if (y === 10) return JJ.hairLight;
      if (y === 11 && x % 3 === 0) return K.cream;
      return side ? JJ.hairDark : JJ.hair;
    },
    (x, y) => (ell(x + 0.5, y + 0.5, 13, 22.5, 12.5, 1.6) ? (y + 0.5 > 22.5 ? K.plateDark : K.plate) : null),
  );
}

function picnic(): PixelFn {
  const W = 52;
  const TOP = [0xfff4f0, 0xf08a90, 0xd84050], EDGE = [0xe0d0cc, 0xc05a64, 0xa82838];
  const along = (x: number) => Number(Math.floor((x + 1) / 4) % 2 === 0);
  const blanket: PixelFn = (x, y) => {
    const fold = x + y;
    if (fold > 62) return null;
    if (y === 15) return x % 2 === 0 ? EDGE[along(x) + 1] : null;
    if (y < 10 || y > 14) return null;
    const inset = Math.max(0, 13 - y);
    if (x < inset || x >= W - inset) return null;
    if (fold > 58) return fold === 62 ? 0xd8c4c0 : 0xf4e4e0;
    const n = along(x) + Number(y <= 11);
    return y === 14 ? EDGE[n] : TOP[n];
  };
  const basket = ascii([
    '....hhhhhh....',
    '...h......h...',
    '..h........h..',
    '..h........h..',
    '..h........h..',
    '.LLLnmnmLLLLL.',
    '.lllmnmnmllll.',
    '.ABAnmnmnABAB.',
    '.bBbBmnmBbBbB.',
    '.ABABAnABABAB.',
    '.bBbBbBbBbBbB.',
    '.ABABABABABAB.',
    '.dddddddddddd.',
  ], { h: 0x7a4a2a, L: 0xe8c080, l: 0xc8965a, A: 0xd8a860, B: 0xb8864a, b: 0x8a5a32, d: 0x6a4228, n: JJ.scarf, m: 0x9ae0d8 });
  const apple = ascii(['.s.', 'rwr', 'rrR', '.R.'], { s: 0x6a4228, w: 0xff9a8a, r: 0xe0403a, R: 0xb02a2a });
  return stack(at(basket, 33, 1), at(apple, 29, 9), blanket);
}

/** `symbol`: # filled */
function emote(out: Img[], name: Emote, symbol: string[], color: number): void {
  const rows = [
    '...wwwww...',
    '..wwwwwww..',
    '.wwwwwwwww.',
    'wwwwwwwwwww',
    'wwwwwwwwwww',
    'wwwwwwwwwww',
    'wwwwwwwwwww',
    '.wwwwwwwww.',
    '..wwwwwww..',
    '...wwwww...',
    '....ww.....',
    '....w......',
  ].map((r, y) => r.split('').map((c, x) => {
    const s = symbol[y - 2]?.[x - 3];
    return s === '#' ? 's' : c;
  }).join(''));
  asciiImage(out, `emote.${name}`, ['.............', ...rows.map(r => `.${r}.`), '.............'], { w: 0xffffff, s: color }, OUTLINE);
}

function nest(): PixelFn {
  const H = 28, CX = 45, TOP = 9;
  const T = { dark: 0x3a2618, twig: 0x5e3e24, mid: 0x7a5230, light: 0x9a6a3c, hi: 0xc08e54, straw: 0xd8b060, strawDark: 0xa8823a, down: 0xf6f6fa, downShade: 0xcacad4 };
  const PLUME = {
    lime: { hi: PLUMAGE.lime.shine, body: PLUMAGE.lime.body, shade: PLUMAGE.lime.shade },
    teal: { hi: PLUMAGE.teal.shine, body: PLUMAGE.teal.body, shade: PLUMAGE.teal.shade },
    gray: { hi: PLUMAGE.gray.shine, body: PLUMAGE.gray.light, shade: PLUMAGE.gray.shade },
  };
  /** [base x, y, lean (degrees, clockwise), length, whose] */
  const FEATHERS: [number, number, number, number, keyof typeof PLUME][] = [[20, TOP + 12, -50, 9, 'lime'], [45, TOP + 12, 50, 9, 'teal'], [70, TOP + 12, -50, 9, 'gray']];
  const POKES: [number, number, number, number][] = [
    [8, TOP + 2, 3, TOP - 2], [30, TOP, 28, TOP - 3], [62, TOP, 65, TOP - 3], [83, TOP + 2, 88, TOP - 1],
    [2, TOP + 6, -2, TOP + 3], [88, TOP + 7, 91, TOP + 5], [48, TOP, 50, TOP - 4], [20, TOP + 1, 16, TOP - 2], [70, TOP + 15, 75, TOP + 18],
  ];
  const STRAW: [number, number, number, number][] = [[11, TOP + 1, 9, TOP + 6], [41, TOP + 1, 42, TOP + 7], [63, TOP + 1, 61, TOP + 5], [79, TOP + 1, 81, TOP + 6]];
  const DOWN = [[33, TOP - 0.5], [46, TOP - 0.2], [84, TOP + 0.5]];
  const inBowl = (px: number, py: number) => py >= TOP && ell(px, py, CX, TOP + 1, CX - 0.5, H - TOP - 1);
  const feather = (px: number, py: number): number | null => {
    for (const [bx, by, lean, len, p] of FEATHERS) {
      const r = (lean * Math.PI) / 180, tipX = bx + Math.sin(r) * len, tipY = by - Math.cos(r) * len;
      if (segDist(px, py, bx, by, tipX, tipY) < 0.45) return PLUME[p].shade;
      const [u, v] = turned(px, py, bx + Math.sin(r) * len * 0.55, by - Math.cos(r) * len * 0.55, lean);
      if (ell(u, v, 0, 0, 2.1, len * 0.45)) return u < -0.6 ? PLUME[p].hi : u > 0.9 ? PLUME[p].shade : PLUME[p].body;
    }
    return null;
  };
  return (x, y) => {
    const px = x + 0.5, py = y + 0.5;
    const f = feather(px, py);
    if (f !== null) return f;
    if (DOWN.some(([dx, dy]) => ell(px, py, dx, dy, 2, 1.4))) return py > TOP ? T.downShade : T.down;
    if (POKES.some(([ax, ay, bx, by]) => segDist(px, py, ax, ay, bx, by) < 0.6)) return noise(x, y) > 0.6 ? T.hi : T.light;
    if (STRAW.some(([ax, ay, bx, by]) => segDist(px, py, ax, ay, bx, by) < 0.5)) return py < TOP + 3 ? T.straw : T.strawDark;
    const lump = noise(Math.floor(x / 3), 40);
    if (y === TOP - 1 && lump > 0.7 && inBowl(px, py + 1)) return lump > 0.85 ? T.straw : T.hi;
    if (y === TOP && lump < 0.12) return null;
    if (!inBowl(px, py)) return null;
    if (y <= TOP + 1) return noise(x, 31) > 0.7 ? T.straw : noise(x, 32) > 0.5 ? T.hi : T.light;
    const a = Math.floor((x + y * 1.6 + noise(Math.floor(x / 3), 7) * 3) / 3) % 3, b = Math.floor((x - y * 1.4 + 200) / 4) % 3;
    const c = a === 0 ? (b === 0 ? T.dark : T.mid) : b === 0 ? T.twig : T.light;
    return y > H - 5 ? (bayer(x, y) < 0.5 ? T.dark : T.twig) : y > H - 8 && c === T.light ? T.mid : c;
  };
}

// its trunk runs to the bottom: the cutscenes stand it behind the ground
const FIR_W = 80, FIR_H = 145, FIR_CX = (FIR_W - 1) / 2, FIR_CROWN = 6, FIR_TIERS = 9;
const fir = (): PixelFn => {
  const trunkTop = FIR_H - 11, th = (trunkTop - FIR_CROWN) / FIR_TIERS;
  const boughs: PixelFn = (x, y) => {
    const d = x - FIR_CX;
    if (y >= trunkTop) return Math.abs(d) <= 3 ? (d < -1 ? FIR.trunkLit : FIR.trunk) : null;
    if (y < FIR_CROWN) return Math.abs(d) < 0.6 ? FIR.dark : null;
    const yy = y - FIR_CROWN, within = (yy % th) / th;
    const half = (yy / (trunkTop - FIR_CROWN)) * (FIR_CX - 1) * (0.5 + 0.5 * within) + 0.8;
    if (Math.abs(d) > half) return null;
    if (within > 0.82 && Math.abs(d) > half * 0.35) return FIR.dark;
    if (noise(x * 3 + 5, y * 2) > 0.92) return FIR.dark;
    return d > half * 0.2 ? FIR.dark : d > -half * 0.25 ? FIR.mid : FIR.light;
  };
  return snowed((x, y) => {
    const c = boughs(x, y);
    if (c === null || y <= FIR_CROWN + 6 || y >= trunkTop - 4) return c;
    // the string of lights, swagging across the boughs
    for (let k = 0; k < 4; k++) {
      const y0 = FIR_CROWN + 16 + k * 28, sag = 5 * Math.sin(((x - FIR_CX) / 30 + 0.5) * Math.PI);
      const off = y - (y0 + (x - FIR_CX) * 0.35 + sag);
      if (Math.abs(off) < 0.6) return LIGHTS.wire;
      if ((x + k * 3) % 7 === 0 && off > 0.4 && off < 2.4) return LIGHTS.unlit[(x + k) % 3];
    }
    return c;
  }, 3);
};
/** Pressed into the ground's snow: its top 3 rows. */
const PRINT = { pad: DUSK[4], toe: DUSK_SNOW.shade };
const pawPrints = (): PixelFn => (x, y) => {
  const u = x % 16;
  for (const [u0, dy] of [[1, 0], [8, 1]]) {
    // toes over a pad, squashed by the view
    if (y === dy && (u === u0 || u === u0 + 2 || u === u0 + 4)) return PRINT.toe;
    if (y === dy + 1 && u >= u0 + 1 && u <= u0 + 3) return PRINT.pad;
  }
  return null;
};
const SLED = { runner: 0xd8283a, runnerDark: 0x9a1828, wood: 0xc8783a, woodLit: 0xe8a05a, woodDark: 0x8a4a22 };
const sled = (): PixelFn => (x, y) => {
  const S = SLED;
  if (y === 7 && x >= 2 && x <= 27) return S.runner;
  if ((x === 28 && y === 6) || (x === 29 && (y === 5 || y === 4)) || (x === 28 && y === 3)) return x === 28 && y === 3 ? S.runnerDark : S.runner;
  if (x === 1 && y === 6) return S.runner;
  if ((y === 5 || y === 6) && (x === 6 || x === 7 || x === 20 || x === 21)) return S.runnerDark;
  if (y >= 2 && y <= 4 && x >= 2 && x <= 26) {
    if (x % 6 === 1) return S.woodDark;
    return y === 2 ? S.woodLit : y === 4 ? S.woodDark : S.wood;
  }
  return null;
};
const KICKER = { ...SNOW, ice: 0xc8f0ff, iceDeep: 0x8ed0f0, glint: 0xffffff };
// centered on the sprite's x: the face's foot is its column 1
const RAMP_W = 2 * (RAMP.foot + 1), RAMP_H = 28;
const RAMP_BACK = [25.5, 25, 24, 22.5, 20.5, 18, 15, 11.5, 8, 4.5, 2];
const ramp = (): PixelFn => (x, y) => {
  const K = KICKER, u = x - 1, v = RAMP_H - 1 - y;
  const t = u <= RAMP.face ? rampRise(u) : (RAMP_BACK[u - RAMP.face - 1] ?? 0) + (noise(u, 3) - 0.5) * 1.2;
  const lump = v < 2 && noise(Math.floor(x / 3), 1) > 0.6;
  if (u < 0 || (v >= t && !lump)) return null;
  if (u <= RAMP.face && v >= t - 3) return v >= t - 1 ? ((u * 5) % 11 === 0 ? K.glint : K.ice) : v >= t - 2 ? K.iceDeep : K.lit;
  if (v >= t - 1) return K.lit;
  // packed in bands, following the slope
  if ((v + Math.floor(u * 0.45)) % 7 === 0) return K.shade;
  const depth = (t - v) / Math.max(1, t);
  if (depth > 0.55 && bayer(x, y) < depth - 0.4) return K.shade;
  return u > RAMP.face && bayer(x, y) < 0.5 ? K.shade : K.mid;
};

export function makeProps(out: Img[]): void {
  image(out, 'prop.sled', 32, 9, sled(), OUTLINE);
  image(out, 'prop.ramp', RAMP_W, RAMP_H, ramp(), OUTLINE);
  image(out, 'prop.fir', FIR_W, FIR_H, fir(), OUTLINE);
  image(out, 'prop.paw_prints', 120, 3, pawPrints());
  sheet(out, 'prop.cat_tree', [0, 1, 2].map(catTree));
  sheet(out, 'prop.cake', [cake(0), cake(1), cake(0, true), cake(1, true)], OUTLINE);
  image(out, 'prop.nest', 90, 28, nest(), OUTLINE);
  asciiImage(out, 'prop.cat_feather', [
    '......qqr',
    '.....fqrt',
    '....ffFt.',
    '...ffFf..',
    '..ffFf...',
    '..fFf....',
    '..Ff.....',
    '.F.......',
    'F........',
  ], CAT_COLORS, OUTLINE);
  asciiImage(out, 'prop.note', [
    '................',
    '.....w...ww.....',
    '..w.www.wwww.w..',
    '.wwwwwwwwwwwww..',
    '.wkkwkkkkwkkww..',
    '.wwwwwwwwwwSww..',
    '.wkkkkwkkkSkkw..',
    '.wwwwwwwwSwwww..',
    '.wkkwkkkSkwkkw..',
    '.wwwwwwSwwwwww..',
    '.ssssssssssssS..',
    '................',
  ], PAPER, OUTLINE);
  asciiImage(out, 'prop.card', [
    '................',
    '.wwwwwwwwwwwS...',
    '.wkkkkkkkwkkSS..',
    '.wwwwwwwwwwwSSS.',
    '.wkkkkwkkkkkkww.',
    '.ssssssssssssss.',
    '.wkkkkkkwwwpwpw.',
    '.wwwwwwwwwwpppw.',
    '.wwwwwwwwwwwpww.',
    '................',
  ], { ...PAPER, p: 0xe8407a }, OUTLINE);
  image(out, 'prop.picnic', 52, 16, picnic(), OUTLINE);
  for (const r of RIVAL_IDS) asciiImage(out, `prop.lock.${r}`, LOCK, lockColors(PLUMAGE[r]), OUTLINE);

  emote(out, 'exclaim', ['..#..', '..#..', '..#..', '..#..', '.....', '..#..'], 0xe03a4a);
  emote(out, 'question', ['.###.', '#...#', '...#.', '..#..', '.....', '..#..'], 0x3a7ad8);
  emote(out, 'heart', ['.....', '##.##', '#####', '.###.', '..#..', '.....'], 0xe8407a);
  emote(out, 'dots', ['.....', '.....', '.....', '#.#.#', '.....', '.....'], 0x3a3a4a);
  emote(out, 'anger', ['#.#..', '.#...', '#.#..', '...#.', '..#.#', '...#.'], 0xe03a4a);
}
