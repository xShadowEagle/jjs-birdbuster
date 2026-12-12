import type Phaser from 'phaser';
import { GAME_H, GAME_W } from '../constants';
import type { Box } from '../geom';

interface Flake { x: number; y: number; fall: number }
interface Gust { x: number; y: number; len: number }

/** Flakes behind the level and in front of it: how many, px/s down, how much of the bird's speed they stream past at, size and look. */
const LAYERS = {
  back: { n: 46, fall: [10, 22], along: 0.25, size: 1, color: 0xc8c0ec, alpha: 0.7 },
  front: { n: 16, fall: [34, 58], along: 1.2, size: 2, color: 0xffffff, alpha: 0.9 },
} as const;
/** At top speed, lines of wind rush past: `n` at a time at most, `perSec` coming each s, px/s, px long, and px they keep from the top and the bottom; a gust blows `gustTimes` as many, `gustPerSec` each s. */
const WIND = { n: 5, perSec: 8, speed: 900, len: [14, 30], top: 24, bottom: 35, alpha: 0.45, gustTimes: 2, gustPerSec: 30 };
/** px/s a front flake gets 1 px longer at, streaking */
const STREAK_PER = 110;

const between = ([a, b]: readonly number[]): number => a + Math.random() * (b - a);

/** Snow falling across the screen, behind the level and in front of it; it streams left the faster the bird goes. */
export default class Snowfall {
  private readonly layers: { g: Phaser.GameObjects.Graphics; flakes: Flake[]; spec: (typeof LAYERS)[keyof typeof LAYERS] }[];
  private readonly wind: Gust[] = [];
  /** s of a gust still to blow, as a sled speeds up */
  private gusting = 0;
  private readonly windG: Phaser.GameObjects.Graphics;

  /** `screen`: where it falls, as what doesn't scroll is placed; more flakes on a bigger one */
  constructor(scene: Phaser.Scene, depths: { back: number; front: number }, private readonly screen: Box) {
    const more = (screen.w * screen.h) / (GAME_W * GAME_H);
    this.layers = (['back', 'front'] as const).map(k => {
      const spec = LAYERS[k];
      const flakes = Array.from({ length: Math.round(spec.n * more) }, () => ({ x: Math.random() * screen.w, y: Math.random() * screen.h, fall: between(spec.fall) }));
      return { g: scene.add.graphics().setScrollFactor(0).setDepth(depths[k]).setPosition(screen.x, screen.y), flakes, spec };
    });
    this.windG = scene.add.graphics().setScrollFactor(0).setDepth(depths.front).setPosition(screen.x, screen.y);
  }

  /** Lines of wind for a moment, as many as at top speed and more. */
  gust(s: number): void { this.gusting = s; }

  /** `speed`: the bird's, px/s; `windy`: at its top speed */
  update(dt: number, speed: number, windy: boolean): void {
    for (const { g, flakes, spec } of this.layers) {
      g.clear().fillStyle(spec.color, spec.alpha);
      const len = spec === LAYERS.front ? spec.size + Math.floor(speed / STREAK_PER) : spec.size;
      for (const f of flakes) {
        f.x -= speed * spec.along * dt;
        f.y += f.fall * dt;
        if (f.y > this.screen.h) { f.y -= this.screen.h + 4; f.x = Math.random() * this.screen.w; }
        if (f.x < -len) f.x += this.screen.w + len;
        g.fillRect(Math.round(f.x), Math.round(f.y), len, spec.size);
      }
    }
    this.gusting = Math.max(0, this.gusting - dt);
    this.blow(dt, windy, this.gusting > 0);
  }

  private blow(dt: number, windy: boolean, gust: boolean): void {
    const g = this.windG.clear().fillStyle(0xffffff, WIND.alpha);
    if ((windy || gust) && this.wind.length < WIND.n * (gust ? WIND.gustTimes : 1) && Math.random() < dt * (gust ? WIND.gustPerSec : WIND.perSec)) this.wind.push({ x: this.screen.w, y: between([WIND.top, this.screen.h - WIND.bottom]), len: between(WIND.len) });
    for (let i = this.wind.length - 1; i >= 0; i--) {
      const w = this.wind[i];
      w.x -= WIND.speed * dt;
      if (w.x + w.len < 0) { this.wind.splice(i, 1); continue; }
      g.fillRect(Math.round(w.x), Math.round(w.y), Math.round(w.len), 1);
    }
  }
}
