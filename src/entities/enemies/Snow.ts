import Phaser from 'phaser';
import { DEPTH, RAMP, TILE } from '../../constants';
import { tex } from '../../assets/keys';
import Enemy, { type Attack, type SpawnArena } from './Enemy';
import type { Box } from '../../geom';

/** px/s along the ground, toward the bird */
export const ROLL_VX = -80;
const SNOWMAN_H = 37, SNOWBALL_R = 22;
/** px: where its hat's brim sits, under the top of its head */
const HAT_SIT = 4;
/** Its squash when boinked, and its hat's flight: ms, and px along and up at the top. */
const BOINKED = { squashMs: 90, flyMs: 700, along: 36, up: 34 };

/** A sled bounces off it from above, or smashes it while it bursts (`SledRide` does). No attack breaks it. */
export abstract class Smashable extends Enemy {
  override readonly weakTo: readonly Attack[] = [];
  /** bounced off, or crashed into */
  private spent = false;

  override get harmless(): boolean { return this.spent; }

  abstract boink(): void;

  spend(): void {
    this.spent = true;
    // calm, if a burst had scared it
    this.clearTint();
  }

  /** Gone at once, into the snow the sled throws up where it was. */
  smash(): void {
    this.alive = false;
    this.setVisible(false);
    // a snowman's hat is still flying
    this.scene.time.delayedCall(BOINKED.flyMs, () => { this.gone = true; });
  }
}

/** one a sled can still bounce off or smash */
export const smashable = (e: Enemy): e is Smashable => e instanceof Smashable && e.alive && !e.harmless;

/** Stands in the way: jump over it, or land on its head to bounce off. */
export class Snowman extends Smashable {
  readonly boxW = 14;
  readonly boxH = 33;
  protected readonly hat: Phaser.GameObjects.Image;

  /** (x, y): the middle of its tile */
  constructor(scene: Phaser.Scene, x: number, y: number, _arena: SpawnArena) {
    super(scene, x, y + TILE / 2 - SNOWMAN_H / 2, tex('enemy.snowman'));
    this.setDepth(DEPTH.enemy);
    scene.add.existing(this);
    this.hat = scene.add.image(x, this.y - SNOWMAN_H / 2 + HAT_SIT, tex('enemy.snowman_hat')).setOrigin(0.5, 1).setDepth(DEPTH.enemy + 0.1);
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.hat.destroy());
  }

  override get box(): Box {
    const feet = this.y + SNOWMAN_H / 2;
    return { x: this.x - this.boxW / 2, y: feet - this.boxH, w: this.boxW, h: this.boxH };
  }

  /** Bounced off: it squashes, its hat flies, and it's harmless after. */
  boink(): void {
    this.spend();
    const y = this.y;
    this.scene.tweens.add({ targets: this, scaleX: 1.2, scaleY: 0.7, y: y + Math.round(SNOWMAN_H * 0.15), duration: BOINKED.squashMs, yoyo: true, ease: 'Quad.out' });
    this.throwHat();
  }

  override spend(): void {
    super.spend();
    this.setAngle(0);
  }

  override smash(): void {
    super.smash();
    this.throwHat();
  }

  private throwHat(): void {
    const hat = this.hat, x0 = hat.x, y0 = hat.y, { along, up } = BOINKED;
    this.scene.tweens.addCounter({
      from: 0, to: 1, duration: BOINKED.flyMs,
      onUpdate: tw => {
        const k = tw.getValue() ?? 0;
        hat.setPosition(x0 + Math.round(along * k), y0 - Math.round(4 * up * k * (1 - k))).setAngle(90 * Math.floor(k * 6)).setAlpha(k < 0.7 ? 1 : (1 - k) / 0.3);
      },
      onComplete: () => hat.setVisible(false),
    });
  }

  protected move(): void {}
}

/** Flo hides in it: his bald head on top, no hat. */
export class FloSnowman extends Snowman {
  constructor(scene: Phaser.Scene, x: number, y: number, arena: SpawnArena) {
    super(scene, x, y, arena);
    this.setTexture(tex('enemy.snowman_flo'));
    this.hat.setVisible(false);
  }
}

/** The bird rides up its face and launches off its lip (`SledRide` does): it doesn't hurt. */
export class Ramp extends Enemy {
  readonly boxW = RAMP.face;
  readonly boxH = RAMP.top;
  override readonly weakTo: readonly Attack[] = [];

  /** (x, y): the middle of its tile */
  constructor(scene: Phaser.Scene, x: number, y: number, _arena: SpawnArena) {
    super(scene, x, y + TILE / 2 + 1, tex('prop.ramp'));
    this.setOrigin(0.5, 1).setDepth(DEPTH.enemy);
    scene.add.existing(this);
  }

  override get harmless(): boolean { return true; }

  override get box(): Box {
    return { x: this.x - RAMP.foot, y: this.y - 1 - this.boxH, w: this.boxW, h: this.boxH };
  }

  /** px along its face from its foot, at `x` */
  along(x: number): number { return x - (this.x - RAMP.foot); }

  protected move(): void {}
}

/** Rolls at the bird along the ground: jump over it, or land on it to bounce off, and it falls apart. */
export class Snowball extends Smashable {
  readonly boxW = 36;
  readonly boxH = 36;

  /** (x, y): the middle of its tile */
  constructor(scene: Phaser.Scene, x: number, y: number, _arena: SpawnArena) {
    super(scene, x, y + TILE / 2 - SNOWBALL_R, tex('enemy.snowball'));
    // in front of a snowman it rolls past, hat and all
    this.setDepth(DEPTH.enemy + 0.2);
    scene.add.existing(this);
  }

  boink(): void { this.smash(); }

  protected move(dt: number): void {
    this.x += ROLL_VX * dt;
    this.rotation += (ROLL_VX * dt) / SNOWBALL_R;
  }
}
