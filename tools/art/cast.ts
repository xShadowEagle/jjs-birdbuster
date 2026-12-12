import { ascii, at, mix, type Img, type PixelFn, type Px } from './lib/pixels.ts';
import { ell, fluffy, segDist } from './lib/shapes.ts';
import { asciiImage, image, sheet } from './lib/assets.ts';
import { CAT_COLORS, FLO, FLO_COLORS, JJ, OUTLINE, SWORD } from './palette.ts';
import { FLO_PROFILE } from './bird.ts';
import { SWEATER, knit } from './sweater.ts';

/** Rows 9-13, columns 10-16 of the sprite. */
const JJ_FACE = ['hhsss..', 'sssEss.', 'sssess.', 'ssssss.', 'hssssm.'];
const JJ_FACE_COLORS: Record<string, number> = { s: JJ.skin, E: JJ.eyeDark, e: JJ.eye, m: JJ.lips, h: JJ.hair };

/** sway: her hair, back; near, far: each ankle's [forward, lift] */
const JJ_POSES: { bob: number; sway: number; near: [number, number]; far: [number, number] }[] = [
  { bob: 0, sway: 0, near: [0, 0], far: [0, 0] },
  { bob: 1, sway: 0.5, near: [0, 0], far: [0, 0] },
  { bob: 1, sway: 0.3, near: [2.2, 0], far: [-2.2, 0] },
  { bob: 0, sway: 0.7, near: [0.2, 0], far: [-0.2, 1] },
  { bob: 1, sway: 0.3, near: [-2.2, 0], far: [2.2, 0] },
  { bob: 0, sway: 0.7, near: [-0.2, 1], far: [0.2, 0] },
];

function jjStand(frame: number): PixelFn {
  const { bob, sway, near, far } = JJ_POSES[frame];
  const wave = (v: number) => Math.sin(v * 0.9 + frame * 1.6);
  return (x, y) => {
    const px = x + 0.5, py = y + 0.5, upperY = py - bob;
    if (Math.hypot(px - 15.4, py - 21.6) < 1.25) return JJ.glove;
    if (segDist(px, py, 13.2, 17.4 + bob, 15, 20.8) < 0.95) return JJ.jacketLight;
    if (Math.hypot(px - 17.4, py - 20.3) < 0.8) return SWORD.guard;
    if (segDist(px, py, 14.4, 22.4, 17, 20.6) < 0.6) return JJ.boot;
    if (segDist(px, py, 13.6, 21.2, 14.8, 23.6) < 0.6) return SWORD.guard;
    const f = JJ_FACE[Math.floor(upperY) - 9]?.[x - 10];
    if (f && f !== '.') return JJ_FACE_COLORS[f];
    if (ell(px, upperY, 12, 15, 3.1, 1.3)) return JJ.scarf;
    if (segDist(px, upperY, 9.5, 15.6, 3.2, 17.6 + wave(px) * 0.8) < 0.8) return JJ.scarfDark;
    const crown = fluffy(px, upperY, 10.4, 8.2, 5.4, 5.2, 9, 0.1) && (upperY < 9 || px < 15.5);
    const back = fluffy(px, upperY, 7.6 - sway, 15, 3.6, 4.6, 7, 0.16);
    const curl = fluffy(px, upperY, 4 - sway * 1.6, 13.4 + sway, 1.8, 1.5, 5, 0.2);
    if (crown || back || curl) {
      if (ell(px, upperY, 9.4, 5.2, 2.4, 1.1) || ell(px, upperY, 13.2, 5.8, 1.2, 0.7)) return JJ.hairLight;
      if (px < 6.8 - sway || upperY > 16.5) return JJ.hairDark;
      return JJ.hair;
    }
    const flare = Math.max(0, py - 21) * 0.3;
    if (upperY >= 15.5 && py < 24.5 && px >= 9.4 - flare && px < 15.2 + flare) {
      if (Math.floor(py) === 20) return JJ.boot;
      return px < 11 ? JJ.jacketDark : JJ.jacket;
    }
    const leg = (hipX: number, ankleX: number, lift: number, isNear: boolean): Px => {
      const ay = 28.6 - lift, w = isNear ? 1.3 : 1.2, bootTop = 29 - lift;
      if (segDist(px, py, hipX, 24, ankleX, ay) < 1.05) return !isNear ? JJ.jacketDark : px > ankleX + 0.1 ? JJ.jacketLight : JJ.jacket;
      const toe = py >= 32 - lift;
      if (py < bootTop || py >= 34 - lift || px < ankleX - w || px >= ankleX + (toe ? w + 1 : w)) return null;
      return Math.floor(py) === bootTop || (isNear && px >= ankleX + 0.3 && !toe) ? JJ.bootLight : JJ.boot;
    };
    const l = leg(13.4, 13.9 + near[0], near[1], true) ?? leg(10.8, 10 + far[0], far[1], false);
    if (l !== null) return l;
    if (segDist(px, py, 12, 22.6, 5, 27.8) < 0.8) return Math.hypot(px - 5, py - 27.8) < 1.2 ? SWORD.guard : JJ.boot;
    return null;
  };
}

const jjPortrait: PixelFn = (x, y) => {
  const px = x + 0.5, py = y + 0.5;
  if (ell(px, py, 12, 12.8, 5.4, 6) && py > 7.6 + Math.max(0, 15.5 - px) * 0.32) {
    if (y === 11 && (x === 8 || x === 9 || x === 14 || x === 15)) return JJ.hairDark;
    if ((y === 12 || y === 13) && (x === 9 || x === 14)) return y === 12 ? JJ.eyeDark : JJ.eye;
    if (y === 14 && x === 12) return JJ.skinDark;
    if (y === 16 && x >= 11 && x <= 13) return x === 12 ? JJ.lips : JJ.mouth;
    return JJ.skin;
  }
  if (segDist(px, py, 14.8, 20.5, 15.8, 23.5) < 0.9) return JJ.scarfDark;
  if (ell(px, py, 12, 20.2, 5.6, 1.7)) return JJ.scarf;
  if (px >= 10 && px < 14 && py >= 17 && py < 20) return JJ.skinDark;
  const rx = 8.4, ry = 7.8, side = 2.6;
  const hair = fluffy(px, py, 12, 10.8, rx, ry, 5, 0.05) || fluffy(px, py, 12 - rx + side, 16.6, side, 4.6, 3, 0.06) || fluffy(px, py, 12 + rx - side, 16.6, side, 4.6, 3, 0.06);
  if (hair) {
    if (ell(px, py, 9.4, 5.2, 3.6, 1.4) || ell(px, py, 15.6, 5.6, 1.6, 0.9)) return JJ.hairLight;
    return py > 17.5 || (py > 9.5 && Math.abs(px - 12) > rx - 1.6) ? JJ.hairDark : JJ.hair;
  }
  if (ell(px, py, 12, 26.5, 11, 5.8)) return Math.abs(px - 12) < 2.5 ? JJ.jacketLight : JJ.jacket;
  return null;
};

/** Letters as in FLO_COLORS. */
const FLO_HEAD = [
  '..kkkk..',
  '.kkkkkk.',
  'kkkkkkkk',
  'kssssssk',
  'srrssrrs',
  'nsessesn',
  'nbssssbn',
  '.bllllb.',
  '.bbmmbb.',
  '..bbbb..',
];

/** `sweater`: his Christmas one, instead of the jacket and tee */
function flo(frame: number, sweater = false): PixelFn {
  const bob = frame === 1 ? 1 : 0, up = frame === 2;
  return (x, y) => {
    const px = x + 0.5, py = y + 0.5, upperY = py - bob;
    const arm = (side: 1 | -1): Px => {
      const [sx, ex, ey, hx, hy] = up ? [5, 6.8, 8.4, 7.3, 2.8] : [5.2, 5.8, 15.8, 6, 19.6];
      const shoulder = [10 + side * sx, 12.8], elbow = [10 + side * ex, ey], hand = [10 + side * hx, hy];
      const wrist = [elbow[0] + (hand[0] - elbow[0]) * 0.45, elbow[1] + (hand[1] - elbow[1]) * 0.45];
      const back = side < 0;
      const onHand = Math.hypot(px - hand[0], upperY - hand[1]) < 1.15;
      if (onHand || segDist(px, upperY, wrist[0], wrist[1], hand[0], hand[1]) < 0.95) {
        return sweater && !onHand && Math.hypot(px - wrist[0], upperY - wrist[1]) < 1.3 ? SWEATER.rib : back ? FLO.skinDark : FLO.skin;
      }
      if (segDist(px, upperY, shoulder[0], shoulder[1], elbow[0], elbow[1]) < 0.95 || segDist(px, upperY, elbow[0], elbow[1], wrist[0], wrist[1]) < 0.95) {
        return sweater ? (back ? SWEATER.shade : SWEATER.body) : back ? FLO.jacketShade : FLO.jacket;
      }
      return null;
    };
    const a = arm(1) ?? arm(-1);
    if (a !== null) return a;
    const h = FLO_HEAD[Math.floor(upperY) - 1]?.[x - 6];
    if (h && h !== '.') return FLO_COLORS[h];
    if (px >= 8.6 && px < 11.4 && upperY >= 10 && upperY < (sweater ? 11.5 : 12)) return FLO.skinDark;
    const row = Math.floor(upperY), shoulders = row === 11 ? 1 : 0;
    if (upperY >= 11.5 && py < 21.5 && px >= 5 + shoulders && px < 15 - shoulders) {
      if (sweater) {
        if ((row === 11 && x >= 8 && x <= 11) || py >= 20.5) return SWEATER.rib;
        return knit(x + 10, Math.floor(upperY - 11.5)) ?? (px < 6.2 ? SWEATER.shade : SWEATER.body);
      }
      if (x === 9 || x === 10) return row === 11 ? FLO.collar : FLO.tee;
      if (row <= 12 && (x === 8 || x === 11)) return FLO.lapel;
      return px < 6.2 || py >= 20.5 ? FLO.jacketShade : FLO.jacket;
    }
    if (py >= 21.5 && py < 29 && px >= 6 && px < 14) return px < 10 ? FLO.jeansDark : FLO.jeans;
    if (py >= 29 && py < 32 && px >= 5.4 && px < 14.6 && !((x === 9 || x === 10) && py < 30)) return Math.floor(py) === 31 ? FLO.sole : FLO.shoe;
    return null;
  };
}

/** [knee, ankle] of a leg; the sole's at y 31 when the ankle's at 29 */
type Pt = readonly [number, number];
type FloLeg = readonly [Pt, Pt];
const BACK: FloLeg = [[6, 24.5], [3, 29]], FRONT: FloLeg = [[13, 23.5], [12.5, 29]], UNDER: FloLeg = [[8.5, 25], [7, 29]], LIFTED: FloLeg = [[11.5, 24], [8.5, 26.5]];
const PUSH_STEPS: { bob: number; near: FloLeg; far: FloLeg }[] = [
  { bob: 1, near: BACK, far: FRONT },
  { bob: 0, near: UNDER, far: LIFTED },
  { bob: 1, near: FRONT, far: BACK },
  { bob: 0, near: LIFTED, far: UNDER },
];
/** his sweater from the hip up to the shoulder, at the pixel centered on (px, py) */
function floTorso(hip: Pt, shoulder: Pt): (px: number, py: number) => Px {
  const ax = shoulder[0] - hip[0], ay = shoulder[1] - hip[1], len = Math.hypot(ax, ay);
  return (px, py) => {
    // across it (u) and down it from the collar (v)
    const rx = px - hip[0], ry = py - hip[1], t = (rx * ax + ry * ay) / (len * len), u = -(rx * ay - ry * ax) / len;
    if (t < -0.1 || t > 1.08 || Math.abs(u) >= 3.6) return null;
    const v = (1 - t) * len;
    if (v < 1.2 || v > len - 0.2) return SWEATER.rib;
    return knit(Math.floor(u + 20), Math.floor(v)) ?? (u < -2 ? SWEATER.shade : SWEATER.body);
  };
}

function floLeg(hip: Pt, [[kx, ky], [fx, fy]]: FloLeg, back: boolean, px: number, py: number): Px {
  if (py >= fy && py < fy + 3 && px >= fx - 1.5 && px < fx + 2.8) return Math.floor(py) === Math.floor(fy) + 2 ? FLO.sole : back ? mix(FLO.shoe, FLO.sole, 0.5) : FLO.shoe;
  if (segDist(px, py, hip[0], hip[1], kx, ky) < 1.75 || segDist(px, py, kx, ky, fx + 0.3, fy) < 1.4) return back ? FLO.jeansDark : FLO.jeans;
  return null;
}

/** From the side, facing right: the torso from hip to shoulder, the arms from the shoulder to each hand, the legs; his head above the shoulder. */
interface SidePose { hip: Pt; shoulder: Pt; near: Pt; far: Pt; legs: readonly [FloLeg, FloLeg] }

function floSide({ hip, shoulder, near, far, legs }: SidePose): PixelFn {
  const torso = floTorso(hip, shoulder), head = [Math.round(shoulder[0] - 2), Math.round(shoulder[1] - 10)];
  return (x, y) => {
    const px = x + 0.5, py = y + 0.5;
    // its cuff a band across the arm, before the hand
    const arm = (sx: number, sy: number, [hx, hy]: Pt, back: boolean): Px => {
      if (Math.hypot(px - hx, py - hy) < 1.25) return back ? FLO.skinDark : FLO.skin;
      const l = Math.hypot(hx - sx, hy - sy), ux = (hx - sx) / l, uy = (hy - sy) / l;
      if (segDist(px, py, sx, sy, hx - ux * 1.2, hy - uy * 1.2) >= 1.05) return null;
      return Math.abs((px - (hx - ux * 2.2)) * ux + (py - (hy - uy * 2.2)) * uy) < 0.8 ? SWEATER.rib : back ? SWEATER.shade : SWEATER.body;
    };
    const nearArm = arm(shoulder[0], shoulder[1] + 1.5, near, false);
    if (nearArm !== null) return nearArm;
    const h = FLO_PROFILE[Math.floor(py) - head[1]]?.[Math.floor(px) - head[0]];
    if (h && h !== '.') return FLO_COLORS[h];
    const body = torso(px, py);
    if (body !== null) return body;
    const farArm = arm(shoulder[0] - 1, shoulder[1] + 0.5, far, true);
    if (farArm !== null) return farArm;
    return floLeg(hip, legs[0], false, px, py) ?? floLeg(hip, legs[1], true, px, py);
  };
}

/** Pushing, leaning in, his arms out. */
const floPush = (step: number): PixelFn => {
  const { bob, near, far } = PUSH_STEPS[step];
  return floSide({ hip: [9, 20 + bob], shoulder: [15, 12 + bob], near: [22, 13.5 + bob], far: [21.5, 12.5 + bob], legs: [near, far] });
};

/** Petting the cat from beside it: his near arm raised to its head, then stroking further out. */
const PET = { hip: [9.5, 20], shoulder: [12.5, 12], hands: [[20.5, 5.5], [22.5, 8]], far: [13.5, 19], legs: [[[10, 25], [10.5, 29]], [[8.5, 25], [8, 29]]] } as const;
const floPet = (frame: number): PixelFn => floSide({ hip: PET.hip, shoulder: PET.shoulder, near: PET.hands[frame], far: PET.far, legs: PET.legs });

/** The left half, mirrored; FLO_PORTRAIT_EXTRA is what isn't symmetric. Letters as in FLO_COLORS. */
const FLO_PORTRAIT_LEFT = [
  '............',
  '............',
  '.........kkk',
  '.......kkkkk',
  '......kkkkkk',
  '.....kkskkkk',
  '.....ksssskk',
  '.....kssssss',
  '.....sssssss',
  '....nssrrrss',
  '....nsssssss',
  '....nsssssss',
  '....nbsssssn',
  '.....bbsssnn',
  '.....bbbsbll',
  '.....bbbbbbm',
  '......bbbbbb',
  '.......bbbbb',
  '...J....lbbb',
  '..JjjjjqQcnn',
  '.JjjjjjjqQtt',
  'JjjjjjjjjqQt',
  'JjjjjjjjjqQt',
  'JjjjjjjjjqQt',
];
const FLO_PORTRAIT_EXTRA: [number, number, string][] = [
  [8, 10, 'w'], [9, 10, 'e'], [8, 11, 'w'], [9, 11, 'e'], [14, 10, 'w'], [15, 10, 'e'], [14, 11, 'w'], [15, 11, 'e'],
  [13, 15, 'm'], [14, 14, 'm'],
];
function floPortrait(): string[] {
  const rows = FLO_PORTRAIT_LEFT.map(r => [...r, ...[...r].reverse()]);
  for (const [x, y, c] of FLO_PORTRAIT_EXTRA) rows[y][x] = c;
  return rows.map(r => r.join(''));
}
function floSweaterPortrait(): PixelFn {
  const rows = floPortrait(), face = ascii(rows, FLO_COLORS);
  return (x, y) => {
    const c = rows[y]?.[x];
    if (c === undefined || !'jJqQct'.includes(c)) return face(x, y);
    if ((y === 19 && 'qQc'.includes(c)) || (y === 20 && 'qQt'.includes(c))) return SWEATER.rib;
    return knit(x, y - 19) ?? (c === 'J' ? SWEATER.shade : SWEATER.body);
  };
}

/** Asleep, but one eye open and its ears flat: grumpy. Letters as in CAT_COLORS. */
const CAT_PEEK = [
  ...Array<string>(10).fill('........................'),
  '...........DDS.......SDD',
  '............SSpS...SpSS.',
  '......LLSSSS.SpSS1SSpS..',
  '....LLSTSSTSLSSS223SSSD.',
  '...LSSTSSTSSLLwkS3SSSSD.',
  '...LSSTSSTSSLLkeLLLkkSD.',
  '..LSSSTSSTSSLWWWWpWWWWS.',
  '..LSSSSSSSSSSLWWkWkWWS..',
  '..DSSSSSSSSSSSLLWWWLL...',
  '...TTLLTTLLTTLLWWWW.....',
];

/** Letters as in CAT_COLORS. */
const CAT_FRAMES: string[][] = [
  [
    '........................',
    '............D.......D...',
    '............SD.....DS...',
    '............SpS...SpS...',
    '............SpSS1SSpS...',
    '...........LSSS223SSSD..',
    '...........LLwkS3SwkSD..',
    '...........LLkeLLLkeSD..',
    '...........LWWWWpWWWWS..',
    '.........SSSLWWkWkWWS...',
    '.......LLSSSSLLWWWLL....',
    '.....LLSSTSSTSWWWWS.....',
    '....LSSSSTSSTSWWWWD.....',
    '...LSSSSSTSSTSLWWWD.....',
    '...LSSSSSTSSTSSWWSD.....',
    '..LSSSSSSSSSSDSWWSD.....',
    '..LSSSSSSSSSSDSWWSD.....',
    '..LSSSSSSSSSDDSWWSD.....',
    '...DSSSSSSWWDSSWWSD.....',
    '....TTLLTTLLTTLWWWW.....',
  ],
  [
    '........................',
    '........................',
    '........................',
    '........................',
    '........................',
    '........................',
    '........................',
    '........................',
    '........................',
    '.............D.......D..',
    '.............SD.....DS..',
    '.............SpS...SpS..',
    '......LLSSSS.SpSS1SSpS..',
    '....LLSTSSTSLSSS223SSSD.',
    '...LSSTSSTSSLLSSS3SSSSD.',
    '...LSSTSSTSSLLkkLLLkkSD.',
    '..LSSSTSSTSSLWWWWpWWWWS.',
    '..LSSSSSSSSSSLWWkWkWWS..',
    '..DSSSSSSSSSSSLLWWWLL...',
    '...TTLLTTLLTTLLWWWW.....',
  ],
  [
    '........................',
    '..tt....................',
    '..rFff..................',
    '.qrfFff.................',
    '..FffFf.................',
    '..qfFffff...............',
    '....fFccf....D.......D..',
    '.....ccccf...SD.....DS..',
    '.......cccf..SpS...SpS..',
    '......LLccfS.SpSS1SSpS..',
    '....LLSTSfTSLSSS223SSSD.',
    '...LSSTSSTSSLLwkS3SwkSD.',
    '...LSSTSSTSSLLkeLLLkeSD.',
    '..LSSSTSSTSSLWWWWpWWWWS.',
    '.TLSSSSSSSSSSLWWkWkWWS..',
    'TT.DSSSSSSSSSSLLWWWLL...',
    '....DSSSSSSSSSWD........',
    '.....SD......SW.DS......',
    '.....WW......SW.DS......',
    '.............WW.WW......',
  ],
  [
    '........................',
    '........................',
    '........................',
    '........................',
    '.....q..................',
    '...q.f..................',
    '..rrFFf......D.......D..',
    '..FfffFcc....SD.....DS..',
    '.tfFffcccc...SpS...SpS..',
    '.tffFfccccfS.SpSS1SSpS..',
    '...ffffcffTSLSSS223SSSD.',
    '...LSSTfSTSSLLwkS3SwkSD.',
    '...LSSTSSTSSLLkeLLLkeSD.',
    '..LSSSTSSTSSLWWWWpWWWWS.',
    '.TLSSSSSSSSSSLWWkWkWWS..',
    'TT.DSSSSSSSSSSLLWWWLL...',
    '....DSSSSSSSSSWD........',
    '.....SD......SW.DS......',
    '.....WW......SW.DS......',
    '.............WW.WW......',
  ],
];
/** The cat's head and body for its gallop: as on the flying frames, without the wings and tail; row 0 is the ears. */
const CAT_BODY = [
  '.............D.......D..',
  '.............SD.....DS..',
  '.............SpS...SpS..',
  '......LLSSSS.SpSS1SSpS..',
  '....LLSTSSTSLSSS223SSSD.',
  '...LSSTSSTSSLLwkS3SwkSD.',
  '...LSSTSSTSSLLkeLLLkeSD.',
  '..LSSSTSSTSSLWWWWpWWWWS.',
  '..LSSSSSSSSSSLWWkWkWWS..',
  '...DSSSSSSSSSSLLWWWLL...',
  '.....DDSSSSSSD..........',
];
/** the bauble it got away with */
const LOOT = { cap: 0xb8b8c8, shine: 0xffffff, body: 0xe8405a, shade: 0x9a2032 };
type CatPaw = [number, number];
/** Paws [near, far], hind and front. The tail streams out behind: two points that pull its curve and its tip, from the ears' row down. */
const GALLOP: { bob: number; back: [CatPaw, CatPaw]; front: [CatPaw, CatPaw]; tail: [CatPaw, CatPaw, CatPaw] }[] = [
  { bob: -2, back: [[1.5, 16.5], [3, 16]], front: [[20.5, 16.5], [19, 16]], tail: [[0, 5.5], [-3, 7.5], [-6, 5.5]] },
  { bob: 0, back: [[2.5, 18], [4, 17.5]], front: [[13.5, 19], [15.5, 19]], tail: [[0.5, 4.5], [-2.5, 4], [-5.8, 6]] },
  { bob: -1, back: [[10, 18], [8.5, 17.5]], front: [[11.5, 18.5], [13, 18]], tail: [[1, 3.5], [-2, 1.5], [-5.2, 2.5]] },
  { bob: 0, back: [[5.5, 19], [7.5, 19]], front: [[19.5, 17], [18, 16.5]], tail: [[0.5, 5], [-2.5, 5], [-5.8, 2]] },
];
/** px the gallop's frames are wider than the cat's others on either side, for its tail */
const TAIL_ROOM = 8;
const TAIL_BASE: CatPaw = [4, 6.5];

/** `(px, py)` from the ears' row down: its stripes, its dark tip, or null off it */
function catTail([b, c, d]: [CatPaw, CatPaw, CatPaw], px: number, py: number): Px {
  const C = CAT_COLORS, a = TAIL_BASE;
  const curve = (t: number, k: 0 | 1) => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k] + 3 * (1 - t) * t * t * c[k] + t ** 3 * d[k];
  let nearest = Infinity, at = 0, along = 0, len = 0, last = a;
  for (let i = 0; i <= 60; i++) {
    const t = i / 60, p: CatPaw = [curve(t, 0), curve(t, 1)], off = Math.hypot(px - p[0], py - p[1]) / (1.25 - 0.15 * t);
    len += Math.hypot(p[0] - last[0], p[1] - last[1]);
    if (off < nearest) [nearest, at, along] = [off, t, len];
    last = p;
  }
  if (nearest >= 1) return null;
  if (at > 0.8) return C.T;
  if (Math.floor(along) % 4 === 3) return C.D;
  const r = 1.25 - 0.15 * at, down = py - curve(at, 1);
  return down < -0.3 * r ? C.L : down > 0.35 * r ? C.D : C.S;
}

function catRun(step: number): PixelFn {
  const { bob, back, front, tail } = GALLOP[step], C = CAT_COLORS;
  const top = 6 + bob, hip: CatPaw = [5.5, 15 + bob], shoulder: CatPaw = [14.5, 15.5 + bob];
  return (x, y) => {
    const px = x + 0.5, py = y + 0.5, bx = 17.5, by = top + 11.5;
    if (Math.abs(px - bx) < 1 && py > by - 3 && py < by - 2) return LOOT.cap;
    if (Math.hypot(px - bx, py - by) < 2.4) return Math.hypot(px - bx + 0.8, py - by + 0.8) < 0.8 ? LOOT.shine : px - bx + py - by > 1.2 ? LOOT.shade : LOOT.body;
    const leg = ([fx, fy]: CatPaw, [jx, jy]: CatPaw, far: boolean): Px => {
      if (Math.abs(px - fx - 0.3) < 1.2 && Math.abs(py - fy) < 0.7) return far ? C.F : C.W;
      if (segDist(px, py, jx, jy, fx, fy) >= 1.25) return null;
      // lit on one side, shaded on the other, so a leg shows against the body
      const side = (fx - jx) * (py - jy) - (fy - jy) * (px - jx);
      return far ? (side > 0 ? C.D : C.T) : side > 0 ? C.S : C.L;
    };
    const near = leg(front[0], shoulder, false) ?? leg(back[0], hip, false);
    if (near !== null) return near;
    const c = CAT_BODY[y - top]?.[x];
    if (c && c !== '.') return C[c];
    return catTail(tail, px, py - top) ?? leg(front[1], [shoulder[0] - 1, shoulder[1]], true) ?? leg(back[1], [hip[0] + 1, hip[1]], true);
  };
}

const CAT_PORTRAIT = [
  '........................',
  '...D.................D..',
  '...SD...............DS..',
  '...SpD.............DpS..',
  '...SppS...........SppS..',
  '...LpppSSSSSSSSSSSpppD..',
  '...LSppSTSSS1SSSTSppSD..',
  '...LSSSSTSS223SSTSSSSD..',
  '...LSSSSTSSS3SSSTSSSSD..',
  '...LSSSSSSSSSSSSSSSSSD..',
  '..LSSSSeeSSSSSSSeeSSSSD.',
  '..LSSSewkeSSSSSewkeSSSD.',
  '..LTTSekkeSSSSSekkeSTTD.',
  '..LSSSSeeSWpppWSeeSSSSD.',
  '..LTTSSSWWWWpWWWWSSSTTD.',
  '...LSSSWWWkWkWkWWWSSSD..',
  '....LSSWWWWkWkWWWWSSD...',
  '.....LSSWWWWWWWWWSSD....',
  '......LSWWWWWWWWWSD.....',
  '.....LSSLWWWWWWWLSSD....',
  '....LSTSSLWWWWWLSSTSD...',
  '...LSSTSSSWWWWWSSSTSSD..',
  '..LSSSTSSSWWWWWSSSTSSSD.',
  '..LSSSSTSSSWWWSSSTSSSSD.',
];

export function makeCast(out: Img[]): void {
  sheet(out, 'char.jj', JJ_POSES.map((_, i) => jjStand(i)), OUTLINE);
  sheet(out, 'char.flo', [flo(0), flo(1), flo(2)], OUTLINE);
  sheet(out, 'char.flo_xmas', [...[0, 1, 2].map(i => at(flo(i, true), 2)), ...PUSH_STEPS.map((_, i) => floPush(i)), floPet(0), floPet(1)], OUTLINE);
  image(out, 'portrait.jj', 24, 24, jjPortrait, OUTLINE);
  asciiImage(out, 'portrait.flo', floPortrait(), FLO_COLORS, OUTLINE);
  image(out, 'portrait.flo_xmas', 24, 24, floSweaterPortrait(), OUTLINE);
  sheet(out, 'char.cat', [...CAT_FRAMES, CAT_PEEK].map(rows => ascii(rows, CAT_COLORS)), OUTLINE);
  sheet(out, 'char.cat_run', GALLOP.map((_, i) => at(catRun(i), TAIL_ROOM)), OUTLINE);
  asciiImage(out, 'portrait.cat', CAT_PORTRAIT, CAT_COLORS, OUTLINE);
}
