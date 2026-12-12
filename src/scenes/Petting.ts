import Phaser from 'phaser';
import { CAT_TREE_STEPS, DEPTH } from '../constants';
import { UI } from '../ui/colors';
import { sfx } from '../audio/sfx';
import { anim, tex } from '../assets/keys';

const PET = {
  strokes: 3,
  /** the ring closes in `ms`, from this radius to that; a press within `near` px of `at` is a good stroke */
  ms: 900,
  from: 38,
  to: 6,
  at: 14,
  near: 5,
  gapMs: 300,
  /** how long a stroke and the cat's peek after a bad one show */
  strokeMs: 220,
  peekMs: 500,
};
/** Flo's climb up the cat tree and back down: ms a hop, px high */
const CLIMB = { hopMs: 170, up: 7 };

type Spot = readonly [number, number];

/** A tilt of the cat's, stopping the one still going, so they don't fight. */
export function tiltCat(scene: Phaser.Scene, cat: Phaser.GameObjects.Sprite, tween: Omit<Phaser.Types.Tweens.TweenBuilderConfig, 'targets'>): void {
  for (const tw of scene.tweens.getTweensOf(cat)) if (tw.data.some(d => 'key' in d && d.key === 'angle')) tw.stop();
  scene.tweens.add({ targets: cat, ...tween });
}

/** Flo pets the sleeping cat while the song waits: he climbs the cat tree beside it, a ring closes on it, and each press strokes it. */
export default class Petting {
  /** Flo is up the cat tree, or on his way: his pose is the petting's */
  floUp = false;
  private stroke?: { start: number; n: number; good: number };
  /** Flo's hop going on, the wait before he climbs down, the cat's peek: one each */
  private hopping?: Phaser.Tweens.Tween;
  private downSoon?: Phaser.Time.TimerEvent;
  private peekEnd?: Phaser.Time.TimerEvent;
  private readonly ring: Phaser.GameObjects.Graphics;

  /**
   * `at`: the tree's middle, the cat's feet and the ground (px), and where Flo stands below; `done`: after the last stroke, with the share of
   * strokes that were good.
   */
  constructor(private readonly scene: Phaser.Scene, private readonly flo: Phaser.GameObjects.Sprite, private readonly cat: Phaser.GameObjects.Sprite,
    private readonly at: { treeX: number; catY: number; ground: number; floX: number }, private readonly done: (good: number) => void) {
    this.ring = scene.add.graphics().setDepth(DEPTH.fx);
  }

  private get now(): number { return this.scene.time.now; }

  private get petting(): boolean { return !!this.stroke && this.stroke.n < PET.strokes; }

  /** He climbs up, from wherever he is; the first ring starts when he's there. */
  start(): void {
    this.hopping?.stop();
    this.downSoon?.remove();
    this.floUp = true;
    const stroke = { start: Infinity, n: 0, good: 0 };
    this.stroke = stroke;
    this.climb(CAT_TREE_STEPS, () => { this.flo.play(anim('flo_xmas_reach')); stroke.start = this.now; });
    tiltCat(this.scene, this.cat, { angle: { from: -4, to: 4 }, duration: 90, yoyo: true, repeat: 2, onComplete: () => this.cat.setAngle(0) });
  }

  /** what's timed on the scene's clock waits `ms` too */
  postpone(ms: number): void {
    if (this.stroke) this.stroke.start += ms;
  }

  /** the ring is where a press makes a good stroke */
  near(): boolean { return this.petting && this.now >= this.stroke!.start && this.ringNear(); }

  update(): void {
    const s = this.stroke!, age = this.now - s.start;
    this.ring.clear();
    if (age < 0) return;
    if (age >= PET.ms) { this.judge(false); return; }
    this.circle(PET.at, UI.gold);
    this.circle(this.ringRadius(), this.ringNear() ? UI.gold : 0xffffff);
  }

  /** with a dark edge, to show on the gray cat too */
  private circle(r: number, color: number): void {
    const x = this.at.treeX, y = this.at.catY - 7;
    this.ring.lineStyle(4, UI.panel, 0.7).strokeCircle(x, y, r).lineStyle(2, color).strokeCircle(x, y, r);
  }

  press(): void {
    if (this.now < this.stroke!.start) return;
    this.flo.play(anim('flo_xmas_stroke'));
    this.scene.time.delayedCall(PET.strokeMs, () => { if (this.petting) this.flo.play(anim('flo_xmas_reach')); });
    this.judge(this.ringNear());
  }

  /** down again, after the last stroke shows */
  climbDown(): void {
    const down: Spot[] = [...CAT_TREE_STEPS.slice(0, -1).reverse(), [this.at.floX - this.at.treeX, 0]];
    this.downSoon = this.scene.time.delayedCall(PET.strokeMs, () => this.climb(down, () => { this.floUp = false; }));
  }

  private ringRadius(): number {
    const age = this.now - this.stroke!.start;
    return PET.from - (PET.from - PET.to) * Phaser.Math.Clamp(age / PET.ms, 0, 1);
  }

  private ringNear(): boolean { return Math.abs(this.ringRadius() - PET.at) <= PET.near; }

  /** Flo hops to each spot in turn, then `then`. */
  private climb([spot, ...rest]: readonly Spot[], then: () => void): void {
    if (!spot) { then(); return; }
    const x0 = this.flo.x, y0 = this.flo.y, x1 = this.at.treeX + spot[0], y1 = this.at.ground - spot[1];
    this.flo.play(anim('flo_xmas_idle'));
    this.hopping = this.scene.tweens.addCounter({
      from: 0, to: 1, duration: CLIMB.hopMs,
      onUpdate: tw => {
        const k = tw.getValue() ?? 0;
        this.flo.setPosition(Math.round(x0 + (x1 - x0) * k), Math.round(y0 + (y1 - y0) * k - 4 * CLIMB.up * k * (1 - k)));
      },
      onComplete: () => this.climb(rest, then),
    });
  }

  private judge(good: boolean): void {
    const s = this.stroke!;
    s.n++;
    if (good) {
      s.good++;
      sfx.purr();
      this.scene.tweens.add({ targets: this.cat, scaleX: 1.08, scaleY: 0.88, duration: 160, yoyo: true, ease: 'Sine.inOut' });
      const heart = this.scene.add.image(this.at.treeX + 6, this.at.catY - 18, tex('emote.heart')).setDepth(DEPTH.fx);
      this.scene.tweens.add({ targets: heart, y: heart.y - 14, alpha: 0, duration: 800, onComplete: () => heart.destroy() });
    } else {
      sfx.mrrp();
      this.cat.play(anim('cat_peek'));
      this.peekEnd?.remove();
      this.peekEnd = this.scene.time.delayedCall(PET.peekMs, () => { if (this.petting || s.good) this.cat.play(anim('cat_sleep')); });
      tiltCat(this.scene, this.cat, { angle: { from: 8, to: 0 }, duration: 140 });
    }
    if (s.n < PET.strokes) { s.start = this.now + PET.gapMs; return; }
    this.ring.clear();
    this.done(s.good / PET.strokes);
  }
}
