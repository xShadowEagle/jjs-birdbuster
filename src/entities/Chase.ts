import Phaser from 'phaser';
import { DEPTH, GROUND_Y } from '../constants';
import type { ChaseDef } from '../levels';
import { stepped } from './Enemies';
import type Pickups from './Pickups';
import type Player from './Player';
import type Track from '../track/Track';
import type Fx from '../fx';
import { sfx } from '../audio/sfx';
import { anim, tex } from '../assets/keys';
import { ANIMS } from '../assets/manifest';

/** s between the jingle's rings, and how loud: `near` caught up, `far` at the edge of getting away */
const JINGLE = { near: 0.8, far: 4, loudNear: 1.5, loudFar: 0.6 };
/** The cat ahead, near the end: px ahead of the bird for each s of lead, and when caught up; and px/s it runs at most, in sight. */
const CAT = { perSec: 60, near: 40, run: 160 };
/** Over a pit the cat leaps, from px before its edge to px past the far one, up a share of that; in the air, stretched out. */
const CAT_LEAP = { margin: 10, rise: 0.35, frame: ANIMS.cat_run.frames[0] };
/** golden baubles twinkle: glints each s, and px from their middle */
const SHINE = { perSec: 2.5, spread: 7 };

interface Course { player: Player; track: Track; pickups: Pickups; fx: Fx }

/** The jingle the bird catches up with, the cat that makes it, and the baubles it dropped. */
export default class Chase {
  /** s: the jingle ahead */
  lead: number;
  private nextJingle = 0;
  private readonly cat: Phaser.GameObjects.Sprite;
  /** px ahead of the screen's left the cat is shown at */
  private catX = 0;

  /** `screenW`: px of the world on screen */
  constructor(private readonly scene: Phaser.Scene, private readonly def: ChaseDef, private readonly course: Course, private readonly screenW: number) {
    this.lead = def.lead;
    this.cat = scene.add.sprite(0, GROUND_Y, tex('char.cat_run')).setOrigin(0.5, 1).setDepth(DEPTH.enemy - 0.5).setVisible(false).play(anim('cat_run'));
  }

  /** 0 caught up, 1 at the edge of getting away */
  get far(): number { return this.lead / this.def.escape; }

  /** The jingle pulls away while the bird is slower, and rings the closer the more often. */
  update(clock: number): 'caught' | 'gone' | 'on' {
    const { def, course: { player, track } } = this;
    if (!player.dead) this.lead = Math.max(0, this.lead + stepped(this.scene) * (1 - player.speed / def.pace));
    if (this.lead === 0) return 'caught';
    if (this.lead >= def.escape) return 'gone';
    if (this.lead < def.lead / 2) track.once(def.halfway);
    if (clock < this.nextJingle) return 'on';
    sfx.jingle(JINGLE.loudNear + (JINGLE.loudFar - JINGLE.loudNear) * this.far);
    this.nextJingle = clock + (JINGLE.near + (JINGLE.far - JINGLE.near) * this.far) * 1000;
    return 'on';
  }

  /** It pulls away by a hit's or a fall's worth. True once it's gone. */
  setback(kind: 'hit' | 'fall'): boolean {
    this.lead += this.def[kind];
    return this.lead >= this.def.escape;
  }

  /** After the track: `birdX` is px from the screen's left. */
  show(camLeft: number, birdX: number, dt: number, started: boolean): void {
    this.shine(dt);
    this.runAhead(camLeft, birdX, dt, started);
  }

  private shine(dt: number): void {
    const { pickups, fx } = this.course, r = SHINE.spread;
    for (const [image, kind] of pickups.all) {
      if (kind !== this.def.item || Math.random() > SHINE.perSec * dt) continue;
      fx.glint(image.x + Math.round((Math.random() * 2 - 1) * r), image.y + Math.round((Math.random() * 2 - 1) * r));
    }
  }

  /** The cat, once it's near enough to see: the lead as px ahead, galloping. */
  private runAhead(camLeft: number, birdX: number, dt: number, started: boolean): void {
    const cat = this.cat, ahead = Math.round(birdX) + CAT.near + Math.round(this.lead * CAT.perSec);
    // in sight, it runs there: a crash's lead would make it jump
    this.catX = cat.visible ? Phaser.Math.Clamp(ahead, this.catX - CAT.run * dt, this.catX + CAT.run * dt) : ahead;
    const up = this.leap(camLeft + this.catX);
    if (up > 0 && cat.anims.isPlaying) cat.stop().setFrame(CAT_LEAP.frame);
    else if (up === 0 && !cat.anims.isPlaying) cat.play(anim('cat_run'));
    cat.setVisible(started && this.catX < this.screenW + cat.width).setPosition(camLeft + Math.round(this.catX), GROUND_Y - up);
  }

  /** px up the cat is at `x` in the world: leaping a pit, or 0 on the ground */
  private leap(x: number): number {
    for (const pit of this.course.track.layout.pits) {
      const from = pit.x0 - CAT_LEAP.margin, to = pit.x1 + CAT_LEAP.margin;
      if (x <= from || x >= to) continue;
      const k = (x - from) / (to - from);
      return Math.round(4 * k * (1 - k) * CAT_LEAP.rise * (to - from));
    }
    return 0;
  }
}
