import { ascii, mix, paintAscii, seeThrough, type Img, type PixelFn } from './lib/pixels.ts';
import { asciiImage, image, sheet } from './lib/assets.ts';
import { PAGE_IMAGES } from '../../src/assets/manifest.ts';
import { RAINBOW, UI } from '../../src/ui/colors.ts';
import { beside, noise, rell, segDist } from './lib/shapes.ts';
import { RIVAL_IDS } from '../../src/rivals.ts';
import { COCONUT, DUST, LIGHTS, OUTLINE, PLUMAGE, SNOW, rainbowAt, type Plumage } from './palette.ts';

const FEATHER = { light: 0xf6f6f8, mid: 0xd4d5dc, edge: 0xa8aab6, tip: 0x80828f, shaft: 0x8c8c96, quill: 0x64646e, outline: 0x33333d };

const feather: PixelFn = (x, y) => {
  const C = FEATHER, tx = 13.5, ty = 1.5, bx = 2.5, by = 14.5;
  const L = Math.hypot(bx - tx, by - ty), dx = (bx - tx) / L, dy = (by - ty) / L;
  const px = x + 0.5 - tx, py = y + 0.5 - ty;
  const u = px * dx + py * dy, v = px * -dy + py * dx, t = u / L;
  if (t < -0.02 || t > 1.02) return null;
  if (Math.abs(v) <= 0.55 && t > 0.06) return t > 0.78 ? C.quill : C.shaft;
  if (t > 0.78) return null;
  const half = t < 0.35 ? 2.9 * Math.sin((t / 0.35) * Math.PI / 2) : 2.9 * (1 - ((t - 0.35) / 0.43) * 0.65);
  if (Math.abs(v) > half) return null;
  if (v > half * 0.25 && (Math.abs(t - 0.42) < 0.035 || Math.abs(t - 0.6) < 0.035)) return null;
  if (t < 0.16) return C.tip;
  return Math.abs(v) / half > 0.7 ? C.edge : v < 0 ? C.light : C.mid;
};

const KEY = [
  '.................',
  '....L.L.L........',
  '....LBLBL........',
  '...LLLBBBs.......',
  '.kkLLwrBBs.......',
  '.KkBBrrBss.......',
  '...BBBBBsLLLLLLL.',
  '....sBBsssssssss.',
  '.....sss....B.B..',
  '............D.D..',
  '.................',
];
const keyColors = (p: Plumage) => ({ L: p.light, B: p.body, s: p.shade, D: p.shade2, r: p.eye, w: 0xffffff, k: p.beak, K: p.beakDark });

const GOLD = { lit: UI.gold, mid: 0xe8a83a, dark: 0xb07a28, glare: 0xfffbe0, cap: 0x9a7a3a, capLit: 0xc8a860 };
/** a round golden bauble on a hook, lit from the top left */
const bauble = (x: number, y: number) => {
  const cx = 11.5, cy = 14.5, r = 9.6, px = x + 0.5, py = y + 0.5;
  if ((y === 0 && (x === 11 || x === 12)) || (y >= 1 && y <= 2 && (x === 10 || x === 13))) return UI.dim;
  if (y >= 3 && y <= 5 && x >= 9 && x <= 14) return y === 3 ? GOLD.capLit : GOLD.cap;
  if (Math.hypot(px - cx, py - cy) > r) return null;
  if (Math.hypot(px - (cx - 3.5), py - (cy - 3.5)) < 2.2) return GOLD.glare;
  const k = (px - cx + (py - cy)) / r;
  return k > 0.75 ? GOLD.dark : k > 0.2 ? GOLD.mid : GOLD.lit;
};

export function makeItems(out: Img[]): void {
  // the Level adds its glints
  image(out, 'item.bauble', 24, 26, bauble, OUTLINE);
  image(out, 'item.feather', 16, 16, feather, FEATHER.outline);
  asciiImage(out, 'item.berry', [
    '............',
    '.....g.g....',
    '...gGgggG...',
    '...rgLLgr...',
    '..rhrhrrrr..',
    '..hrHrrrrr..',
    '.hrhrrrrrmr.',
    '.rhrrrrrmrd.',
    '.hrrrrrmrdd.',
    '..rrrmmrdd..',
    '..rrmrrddd..',
    '....rmdd....',
    '............',
  ], { H: 0xfff0f0, h: 0xff9aa6, r: 0xe8384c, m: 0xc42438, d: 0x8e1428, g: 0x5aa83a, L: 0x9ae06a, G: 0x3a7a2a }, OUTLINE);
  asciiImage(out, 'item.firefly', [
    '..............',
    '...k......k...',
    '....k....k....',
    '.ww..BBBB..ww.',
    '.weebebbebeew.',
    '.weewbbbbweew.',
    '..wwwoooowww..',
    '.....yyyy.....',
    '....yYCCYy....',
    '....yYCCYy....',
    '.....yYYy.....',
    '......yy......',
    '..............',
  ], { w: 0xd8ecf8, e: 0xffffff, B: 0x6e6a8c, b: 0x4e4a66, k: 0x2e2a3a, o: 0xf0783a, y: 0xd6f04a, Y: 0xf4ff9a, C: 0xffffe0 }, OUTLINE);
  asciiImage(out, 'item.coconut', [
    '.............',
    '....lllmm....',
    '...llememm...',
    '..lllmemmmm..',
    '..lfmmmmfmm..',
    '.llmmmmmmmdd.',
    '.lmmfmmmmddd.',
    '..mmmmmmddd..',
    '..mmmmfdddd..',
    '...mmmdddd...',
    '.....ddd.....',
    '.............',
  ], COCONUT, OUTLINE);
  for (const r of RIVAL_IDS) asciiImage(out, `item.key.${r}`, KEY, keyColors(PLUMAGE[r]), OUTLINE);
}

const GLOW_D = 30;
/** [reach (0 the center to 1 the edge), opacity] */
const GLOW_RINGS = [[0.35, 0.9], [0.65, 0.45], [1, 0.198]];
const glow: PixelFn = (x, y) => {
  const r = GLOW_D / 2, d = Math.hypot(x + 0.5 - r, y + 0.5 - r) / r;
  const ring = GLOW_RINGS.find(([reach]) => d < reach);
  return ring ? seeThrough(0xffe890, ring[1]) : null;
};

const AIR = 0xc8f0ff, AIR_EDGE = 0xffffff;
function bowShock(x: number, y: number): { f: number; n: number; dy: number; tail: number } {
  const AX = 39.5, AY = 24, R = 12, S = 0.8;
  const px = x + 0.5, py = y + 0.5, t = AX - px, dy = py - AY;
  const q = Math.sqrt(R * R + (dy / S) ** 2);
  return { f: t - (q - R), n: Math.hypot(1, dy / (S * S * q)), dy, tail: Math.min(1, (AY - Math.abs(dy)) / 8) };
}
const dashCone = (frame: number): PixelFn => (x, y) => {
  const { f, n, tail } = bowShock(x, y);
  if (tail <= 0) return null;
  if (Math.abs(f) / n < 0.6) return seeThrough(AIR_EDGE, 0.9 * tail);
  const o = 4 + frame * 2;
  if (Math.abs(f - o) / n < 0.55) return seeThrough(AIR, 0.55 * tail);
  return f > 0 && f < o ? seeThrough(AIR, 0.22 * tail) : null;
};

/** t: 0 to 1 across the bands */
const rainbowAcross = (t: number) => RAINBOW[Math.min(5, Math.floor(t * 6))];
const rainbowCone = (frame: number): PixelFn => (x, y) => {
  const { f, n, dy, tail } = bowShock(x, y), d = f / n;
  if (tail <= 0 || d < -0.6) return null;
  if (d < 1) return seeThrough(rainbowAcross((dy + 24) / 48), 0.9 * tail);
  const o = 4 + frame * 2;
  if (Math.abs(d - o) < 0.55) return seeThrough(AIR_EDGE, 0.6 * tail);
  return d < o ? seeThrough(AIR, 0.15 * tail) : null;
};
const rainbowBlast = (frame: number): PixelFn => (x, y) => {
  const px = x + 0.5 - 32, py = y + 0.5 - 32, R = 7 + frame * 4.6, fade = 1 - frame / 7;
  if (Math.abs(Math.hypot(px, py) - R) < 0.7) return seeThrough(rainbowAt(Math.atan2(py, px)), 0.85 * fade);
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4, v = 0.55 + ((i * 7) % 5) * 0.12, cx = Math.cos(a) * R * v * 1.3, cy = Math.sin(a) * R * v * 1.3 + frame * frame * 0.4;
    if (Math.abs(px - cx) < 1 && Math.abs(py - cy) < 1) return seeThrough(RAINBOW[i % 6], fade);
  }
  return null;
};

/** s: times fx.slash's size. k: 0 at the leading edge to 1 at the back; t: 0 in the middle to 1 at the tips. */
function crescent(x: number, y: number, s: number): { k: number; t: number; fade: number } | null {
  const px = x + 0.5, py = y + 0.5, dy = py - 20 * s, R = 27 * s, r = 24 * s, t = Math.abs(dy) / (20 * s);
  if (t >= 1 || Math.hypot(px - 6 * s, dy) > R || Math.hypot(px - 2 * s, dy) <= r || px < 9 * s) return null;
  const outerX = 6 * s + Math.sqrt(R * R - dy * dy), innerX = Math.abs(dy) < r ? 2 * s + Math.sqrt(r * r - dy * dy) : 9 * s;
  return { k: (outerX - px) / Math.max(1, outerX - innerX), t, fade: Math.min(1, (1 - t) / 0.3) };
}
const LIME = { edge: 0xf4ffc8, light: 0xc8ff6a, body: 0x8ee040 };
const LIME_SCALE = 0.55;
const limeSlash = (frame: number): PixelFn => (x, y) => {
  const c = crescent(x, y, LIME_SCALE);
  if (c) return seeThrough(c.k < 0.25 ? 0xffffff : c.k < 0.6 ? LIME.edge : LIME.light, c.fade);
  const inSlash = (qx: number, qy: number) => (crescent(qx, qy, LIME_SCALE)?.t ?? 1) < 0.9;
  for (let d = 1; d <= 2; d++) if (beside(inSlash, x, y, d)) return seeThrough(LIME.body, (frame ? 0.45 : 0.3) / d);
  return null;
};

const orb = (frame: number): PixelFn => (x, y) => {
  const dx = x + 0.5 - 6, dy = y + 0.5 - 6, d = Math.hypot(dx, dy);
  if (d > 5) return null;
  if (Math.hypot(dx + 1.8, dy + 1.8) < 1.2) return 0xffffff;
  const turn = (Math.atan2(dy, dx) / (Math.PI * 2) + 1 + frame / 4 + d * 0.06) % 1;
  const c = RAINBOW[Math.floor(turn * 6) % 6];
  return d > 3.8 ? mix(c, 0x000000, 0.28) : c;
};

const rainbowBeam = (frame: number): PixelFn => (x, y) => {
  const c = crescent(x - 1, y - 1, 1);
  if (!c) return null;
  return noise(x * 7 + frame * 13, y * 5 + frame * 29) > 0.9 && c.t < 0.8 ? 0xffffff : seeThrough(rainbowAcross(c.k), 0.95 * c.fade);
};

const GEM = { white: 0xffffff, light: 0xffc8dc, pink: 0xff7aa8 };
/** frames of the gem's glow, a loop */
const GEM_FRAMES = 12;
const wave = (phase: number) => Math.sin(phase * Math.PI * 2);

/** A spark on the cat's gem, 1 to 3 px: short below, to leave its eyes free. */
const gemGlint = (_: unknown, i: number): PixelFn => (x, y) => {
  const dx = x - 4, dy = y - 4, d = Math.abs(dx) + Math.abs(dy), reach = dy > 0 ? 1 : 2 + Math.round(wave(i / GEM_FRAMES));
  if (!d) return GEM.white;
  if ((dx && dy) || d > reach) return null;
  return d === 1 ? GEM.light : seeThrough(GEM.pink, d === 2 ? 0.9 : 0.6);
};
/** Soft light from the gem, behind the cat: it breathes, and ripples outward. */
const gemGlow = (_: unknown, i: number): PixelFn => (x, y) => {
  const t = i / GEM_FRAMES, d = Math.hypot(x - 24, y - 24) / (20.5 + 2.5 * wave(t));
  if (d >= 1) return null;
  const light = (1 - d) ** 1.3 * (0.8 + 0.15 * wave(t)) * (1 + 0.35 * wave(t - d));
  // in steps, as pixel art
  return seeThrough(mix(GEM.light, GEM.pink, Math.min(1, d * 1.4)), Math.round(Math.min(0.95, light) * 20) / 20);
};

export function makeFx(out: Img[]): void {
  asciiImage(out, 'fx.spark', [
    '..w..',
    '.wyw.',
    'wyYyw',
    '.wyw.',
    '..w..',
  ], { w: 0xfff3b0, y: 0xffe08a, Y: 0xffffff });
  const POP = { W: 0xffffff, w: 0xfff3b0, y: 0xffe08a };
  sheet(out, 'fx.peck', [
    ['...........', '...........', '...........', '....WWW....', '...W...W...', '...W.W.W...', '...W...W...', '....WWW....', '...........', '...........', '...........'],
    ['...........', '...wwwww...', '..w.....w..', '.w.......w.', '.w.......w.', '.w.......w.', '.w.......w.', '.w.......w.', '..w.....w..', '...wwwww...', '...........'],
    ['...y...y...', '.y.......y.', '...........', 'y.........y', '...........', '...........', '...........', 'y.........y', '...........', '.y.......y.', '...y...y...'],
  ].map(rows => ascii(rows, POP)));
  image(out, 'fx.slash', 34, 40, (x, y) => {
    const c = crescent(x, y, 1);
    return c && seeThrough(c.k < 0.2 ? AIR_EDGE : AIR, (1 - 0.65 * c.k) * c.fade);
  });
  sheet(out, 'fx.dash', [0, 1, 2].map(dashCone));
  sheet(out, 'fx.rainbow_cone', [0, 1, 2].map(rainbowCone));
  sheet(out, 'fx.rainbow_blast', [0, 1, 2, 3, 4, 5].map(rainbowBlast));
  // white: tinted in the game
  asciiImage(out, 'fx.star', ['.......', '...w...', '..wWw..', '.wWWWw.', '..wWw..', '...w...', '.......'], { w: 0xc8c8c8, W: 0xffffff });
  image(out, 'fx.stripe', 4, 2, () => 0xffffff);
  sheet(out, 'fx.rainbow_beam', [0, 1, 2].map(rainbowBeam));
  sheet(out, 'fx.lime_slash', [0, 1].map(limeSlash));
  sheet(out, 'fx.orb', [0, 1, 2, 3].map(orb), OUTLINE);
  // drawn additively
  image(out, 'fx.glow', GLOW_D, GLOW_D, glow);
  const puff = (light: number, edge: number): PixelFn => (x, y) => {
    const d = Math.hypot(x - 2.5, y - 2.5);
    return d > 2.9 ? null : d > 2 ? edge : light;
  };
  image(out, 'fx.puff', 6, 6, puff(DUST.light, DUST.edge));
  image(out, 'fx.snow_puff', 6, 6, puff(SNOW.lit, SNOW.mid));
  // a clump of snow, lit from the top left
  image(out, 'fx.snow_clump', 7, 7, (x, y) => (Math.hypot(x - 3, y - 3) > 2.6 ? null : x + y < 5 ? SNOW.lit : x + y > 7 ? SNOW.shade : SNOW.mid), OUTLINE);
  sheet(out, 'fx.gem_glint', Array.from({ length: GEM_FRAMES }, gemGlint));
  sheet(out, 'fx.gem_glow', Array.from({ length: GEM_FRAMES }, gemGlow));
  sheet(out, 'fx.snow_bits', [
    ['....', '.W..', '....', '....'],
    ['....', '.WW.', '.Wm.', '....'],
    ['....', '.WWm', '.Wms', '....'],
    ['.WW.', 'WWWm', 'WWms', '.ms.'],
  ].map(rows => ascii(rows, { W: SNOW.lit, m: SNOW.mid, s: SNOW.shade })));
}

export function makeHudIcons(out: Img[]): void {
  const pal = { w: UI.text };
  // portrait: the rotate overlay turns it 90 degrees
  paintAscii(out, PAGE_IMAGES['ui.phone'], [
    '.cccccccccc.',
    'cccccccccccc',
    'ccbbbbbbbbcc',
    'ccbllbbbbbcc',
    'ccblbbbbbbcc',
    ...Array(10).fill('ccbbbbbbbbcc'),
    'cccccccccccc',
    'ccccckkccccc',
    '.cccccccccc.',
  ], { c: 0xf4e9c8, b: 0x3a4fb8, l: 0x8ea4ff, k: 0x9a8f78 });
  asciiImage(out, 'ui.pause', [
    '.........',
    '.ww..ww..',
    '.ww..ww..',
    '.ww..ww..',
    '.ww..ww..',
    '.ww..ww..',
    '.ww..ww..',
    '.ww..ww..',
    '.........',
  ], pal, UI.panel);
  asciiImage(out, 'ui.sound', [
    '...........',
    '....w......',
    '...ww..w...',
    '.www.w..w..',
    '.www.w.w.w.',
    '.www.w.w.w.',
    '.www.w..w..',
    '...ww..w...',
    '....w......',
    '...........',
  ], pal, UI.panel);
  const heart = [
    '...........',
    '..hh...hh..',
    '.hwwr.hrrr.',
    '.hwrrrrrrd.',
    '.rrrrrrrrd.',
    '..rrrrrrd..',
    '...rrrrd...',
    '....rrd....',
    '.....d.....',
    '...........',
  ];
  asciiImage(out, 'ui.heart', heart, { w: 0xffffff, h: 0xff8a9c, r: UI.hp, d: 0xa82840 }, UI.panel);
  asciiImage(out, 'ui.heart_empty', heart, { w: 0x4e4466, h: 0x4e4466, r: UI.trough, d: 0x2a2240 }, UI.panel);
  asciiImage(out, 'ui.mute', [
    '...........',
    '....w......',
    '...ww......',
    '.www.w.w.w.',
    '.www.w..w..',
    '.www.w..w..',
    '.www.w.w.w.',
    '...ww......',
    '....w......',
    '...........',
  ], pal, UI.panel);
}

/** Lit from the top left. */
export function makeSongNotes(out: Img[]): void {
  const WHITE = 0xffffff, DEEP = 0x2a1e50;
  const RING_GOLD = { light: 0xfff4c0, base: UI.gold, dark: 0xc8902a }, GRAY = { light: 0xc8c2e0, base: 0x8a84a8, dark: 0x5a5478 };
  const tone = (c: number) => ({ light: mix(c, WHITE, 0.55), base: c, dark: mix(c, DEEP, 0.45) });
  // the lanes' blue and pink, missed, and gold for the one sung to the cat
  const NOTES = [0x8ad8ff, 0xff8ab0, GRAY.base, UI.gold].map(tone);
  /** -1 (shaded) to 1 (lit), across a round thing at (u, v) from its middle */
  const lit = (u: number, v: number) => -(u + v) / Math.SQRT2;
  const HEAD = { x: 6.5, y: 13.5, rx: 4.6, ry: 3.4, deg: -20 };
  sheet(out, 'ui.note', NOTES.map(t => (x: number, y: number) => {
    const px = x + 0.5, py = y + 0.5;
    if (rell(px, py, HEAD.x, HEAD.y, HEAD.rx, HEAD.ry, HEAD.deg)) {
      if (x === 4 && y === 12) return WHITE;
      const l = lit((px - HEAD.x) / HEAD.rx, (py - HEAD.y) / HEAD.ry);
      return l > 0.5 ? t.light : l < -0.45 ? t.dark : t.base;
    }
    if (x === 10 && y >= 3 && y <= 13) return t.base;
    if (x === 11 && y >= 3 && y <= 12) return t.dark;
    if (segDist(px, py, 12, 3.5, 14, 6.5) < 0.8 || segDist(px, py, 14, 6.5, 13.5, 10) < 0.7) return y < 6 ? t.light : t.base;
    return null;
  }), OUTLINE);
  const MID = 13.5;
  sheet(out, 'ui.note_ring', ['idle', 'sung', 'held', 'missed'].map(state => (x: number, y: number) => {
    const d = Math.hypot(x + 0.5 - MID, y + 0.5 - MID), l = lit((x + 0.5 - MID) / d, (y + 0.5 - MID) / d), m = state === 'missed' ? GRAY : RING_GOLD;
    if (d >= 9 && d < 11.5) {
      if (state === 'sung') return d < 10.3 ? WHITE : RING_GOLD.light;
      return d < 10.2 ? (l > 0.3 ? m.light : l < -0.5 ? m.dark : m.base) : l > 0 ? m.base : m.dark;
    }
    if (state === 'sung' && d < 9) return seeThrough(RING_GOLD.base, d < 6 ? 0.5 : 0.7);
    if (state === 'held' && d < 9) return seeThrough(RING_GOLD.base, d < 6 ? 0.25 : 0.4);
    // sung: four sparkles round it
    const ax = Math.abs(x + 0.5 - MID), ay = Math.abs(y + 0.5 - MID);
    if (state === 'sung' && ((ax < 1 && ay > 12.5) || (ay < 1 && ax > 12.5))) return WHITE;
    return null;
  }), OUTLINE);
  // it tiles down, so no outline above or below
  sheet(out, 'ui.note_tail', NOTES.slice(0, 3).map(t => (x: number) => [OUTLINE, t.light, t.base, t.base, t.base, t.dark, OUTLINE][x]));
}

/** ui.bauble's frame order is ANIMS' bauble_swing (the manifest). */
export function makeChristmasBanner(out: Img[]): void {
  // the firs' teal, brighter against the dark panel
  const [r, b, o] = LIGHTS.lit;
  asciiImage(out, 'ui.christmas_tree', [
    '.......y.......',
    '.....yyyyy.....',
    '......yyY......',
    '......ymY......',
    '......lmm......',
    '.....llrrd.....',
    '....lllrrdd....',
    '....ddddddd....',
    '.....llmmd.....',
    '.....llmmd.....',
    '....lbbmmdd....',
    '...llbbmmddd...',
    '..lllllmooddd..',
    '..ddddddooddd..',
    '....lllmmdd....',
    '....lllmmdd....',
    '...llrrmmddd...',
    '..lllrrmmbbdd..',
    '.llllllmmbbddd.',
    'lllloolmmdddddd',
    'ddddooddddddddd',
    '......tTT......',
    '......tTT......',
    '......tTT......',
  ], { y: UI.gold, Y: 0xe0a83c, l: 0x5a9492, m: 0x3a6c74, d: 0x254a58, r, b, o, t: 0x8a5a3a, T: 0x6a4230 });
  const still = [
    '....s....',
    '....s....',
    '....s....',
    '....h....',
    '...h.h...',
    '...YYY...',
    '..rrrrr..',
    '.rwrrrrd.',
    '.rrrrrrd.',
    '.rrrrrrd.',
    '..rrrdd..',
    '...ddd...',
  ];
  // swung: everything below the string's top two pixels one pixel to the side
  const swung = (dx: number) => still.map((r, i) => (i < 2 ? r : dx < 0 ? r.slice(1) + '.' : '.' + r.slice(0, -1)));
  const pal = { s: UI.dim, h: UI.dim, Y: UI.gold, r: UI.hp, w: 0xffffff, d: 0xa82840 };
  sheet(out, 'ui.bauble', [swung(-1), still, swung(1)].map(rows => ascii(rows, pal)));
}
