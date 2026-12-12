// No Phaser here: plain DOM code and the art tools use it too.
export const UI = {
  bg: 0x0b0a12,
  text: 0xfff8e0,
  dim: 0xcfc3a0,
  gold: 0xffd35a,
  panel: 0x1a1020,
  trough: 0x3a3050,
  hp: 0xe8405a,
  flow: 0x8ad8ff,
} as const;

export const RAINBOW = [0xff4a5a, 0xff9a3a, 0xffe14a, 0x6ee05a, 0x4ab4ff, 0xa86aff] as const;

export const BG_RGB = [(UI.bg >> 16) & 255, (UI.bg >> 8) & 255, UI.bg & 255] as const;

export const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** `t` (0 to 1) of `b` mixed into `a`, then `dim` times as bright */
export const mix = (a: number, b: number, t: number, dim = 1): number =>
  [16, 8, 0].reduce((c, sh) => c | (Math.round((((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t) * dim) << sh), 0);
