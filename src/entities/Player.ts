import Phaser from 'phaser';
import { BIRD_BOX as B, BOINK, DASH, DEPTH, GRAVITY, PLAYER as P, RUN_JUMP, SLED_JUMP, SLED_RISE, SWINGS, rampVy, type Swing } from '../constants';
import type { Sled } from '../levels';
import type Controls from '../controls';
import { SHEETS } from '../assets/manifest';
import { anim, tex } from '../assets/keys';
import type { AnimKey } from '../assets/manifest';
import type { Box } from '../geom';
import { nextAttackId } from './enemies/Enemy';

const F = SHEETS['char.bird'];

type Pose = 'idle' | 'run' | 'jump' | 'glide' | 'slide' | 'hurt' | 'dash' | Swing;

export const PlayerEvent = { Jump: 'jump', Land: 'land', Swing: 'swing', Dash: 'dash', Boost: 'boost' } as const;

/** ms a crashed sled's rider rolls over, in quarter turns */
const ROLL_MS = 320;
/** px/s past its cruise a sled leans in at */
const LEAN_PAST = 10;

// Invisible: effects squash `view` instead, since Arcade scales a body with its sprite.
export default class Player extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;
  readonly view: Phaser.GameObjects.Sprite;

  dead = false;
  canStand: () => boolean = () => true;
  /** px/s along, while it runs */
  speed: number = P.runSpeed;
  /** a sled's boosts since it last landed */
  boosts = 0;
  /** riding up a ramp's face, kept there by `SledRide`: it counts as the ground */
  onRamp = false;
  readonly sledView?: Phaser.GameObjects.Image;
  /** the clock at the last step, for the sled's speed */
  private steppedAt = -1;

  private coyoteUntil = 0;
  private bufferUntil = 0;
  private slideUntil = 0;
  private sliding = false;
  private jumping = false;
  airJumps = 0;
  private gliding = false;
  private wasOnGround = true;
  private hurtUntil = 0;
  private rollUntil = 0;
  private burstUntil = 0;
  swing: Swing = 'peck';
  private swingUntil = 0;
  private swingReady = 0;
  private dashUntil = 0;
  private dashReady = 0;
  swingId = 0;
  dashId = 0;
  private blinker?: Phaser.Time.TimerEvent;

  private readonly jump: typeof RUN_JUMP;

  /** `sled`: it rides one */
  constructor(scene: Phaser.Scene, x: number, y: number, private readonly sled?: Sled) {
    super(scene, x, y, tex('char.bird'), 0);
    this.jump = sled ? SLED_JUMP : RUN_JUMP;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setOrigin(0.5, 1).setVisible(false);
    this.view = scene.add.sprite(x, y, tex('char.bird'), 0).setOrigin(0.5, 1).setDepth(DEPTH.player);
    if (sled) this.sledView = scene.add.image(x, y, tex('prop.sled')).setOrigin(0.5, 1).setDepth(DEPTH.player - 0.1);
    this.body.setGravityY(this.jump.gravity - GRAVITY);

    this.setMaxVelocity(this.topSpeed, P.maxFall);
    this.setCollideWorldBounds(true);
    this.respawn(x, y);

    // follow the body after physics has moved it this frame
    const sync = () => this.placeViews(Math.round(this.x), Math.round(this.y));
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, sync);
    this.once(Phaser.GameObjects.Events.DESTROY, () => { scene.events.off(Phaser.Scenes.Events.POST_UPDATE, sync); this.view.destroy(); this.sledView?.destroy(); });
  }

  private get topSpeed(): number { return Math.max(P.runSpeed, this.sled?.burst ?? 0); }

  get onGround(): boolean { return this.onRamp || (this.body.blocked.down && this.body.velocity.y >= 0); }

  private pose(p: Pose): AnimKey {
    const s = this.sled;
    if (!s) return anim(p);
    return anim(p === 'hurt' ? 'sled_hurt' : p === 'jump' ? 'sled_air' : this.speed > s.cruise + LEAN_PAST ? 'sled_lean' : 'sled_ride');
  }

  // in place, so colliders bound to this sprite stay valid across deaths
  respawn(x: number, y: number): void {
    this.body.reset(x, y);
    this.body.checkCollision.none = false;
    this.setVelocity(0, 0);
    this.setSliding(false);
    this.coyoteUntil = 0;
    this.bufferUntil = 0;
    this.slideUntil = 0;
    this.jumping = false;
    this.airJumps = 0;
    this.gliding = false;
    this.dead = false;
    this.wasOnGround = true;
    this.hurtUntil = 0;
    this.boosts = this.burstUntil = 0;
    this.rollUntil = 0;
    this.roll(0);
    this.swingUntil = this.swingReady = 0;
    this.endDash();
    this.dashReady = 0;
    this.speed = this.sled?.start ?? P.runSpeed;
    this.steppedAt = -1;
    this.blink(0);
    this.placeViews(x, y);
    this.view.setScale(1).play(this.pose('idle'));
  }

  /** (x, y): its feet */
  private placeViews(x: number, y: number): void {
    // rolling, it turns about its middle
    this.view.setPosition(x, y - (this.sled ? SLED_RISE : 0) - (this.view.angle ? F.h / 2 : 0));
    this.sledView?.setPosition(x, y + 1);
  }

  hurt(time: number, blinkMs: number): void {
    this.hurtUntil = time + P.hurtMs;
    this.jumping = false; // no jump cut on the hop
    if (this.body.velocity.y > P.hurtHopVel) this.setVelocityY(P.hurtHopVel);
    this.blink(blinkMs);
  }

  /** A sled's crash: it loses some of its speed, and the rider rolls over. */
  crash(time: number): void {
    const s = this.sled!;
    this.speed = Math.max(s.start, this.speed * (1 - s.crash));
    this.boosts = 0;
    this.rollUntil = time + ROLL_MS;
  }

  private roll(time: number): void {
    const quarter = time < this.rollUntil ? 1 + Math.floor((3 * (time - this.rollUntil + ROLL_MS)) / ROLL_MS) : 0;
    this.view.setAngle(quarter * 90).setOrigin(0.5, quarter ? 0.5 : 1);
    if (!quarter) this.rollUntil = 0;
  }

  bursting(time: number): boolean { return time < this.burstUntil; }

  /** 1 as a burst starts, down to 0 as it ends */
  burstLeft(time: number): number { return Math.max(0, this.burstUntil - time) / this.sled!.burstMs; }

  /** A full flow meter, or a bauble: a while at the sled's burst speed. */
  burst(time: number): void {
    const s = this.sled!;
    this.burstUntil = time + s.burstMs;
    this.speed = s.burst;
  }

  /** Faster by `dv`, up to the sled's top speed, but not slower if it's past that already. */
  speedUp(dv: number): void {
    this.speed = Math.max(this.speed, Math.min(this.sled!.max, this.speed + dv));
  }

  /** Off a snowman's head or a snowball: up high, and faster. */
  boink(): void {
    this.launch(BOINK.vel);
    this.boost(this.sled!.boink);
  }

  /** Up a ramp's face: its feet on it at `feet`, rising at `vy` px/s. */
  rideUp(feet: number, vy: number): void {
    // the sprite follows when physics syncs it to the body, after a step
    this.body.y = feet - this.body.height;
    this.setVelocityY(vy);
    this.onRamp = true;
  }

  /** Off a ramp's lip: faster, and the higher the faster it goes. */
  rampUp(): void {
    this.boost(this.sled!.ramp);
    this.launch(rampVy(this.speed));
  }

  /** Up at `vy`, with the double jump still to come. */
  private launch(vy: number): void {
    this.onRamp = false;
    this.setVelocityY(vy);
    this.jumping = false;
    this.airJumps = 1;
    this.bufferUntil = this.coyoteUntil = 0;
    this.wasOnGround = false;
    this.emit(PlayerEvent.Jump, false);
  }

  /** A timer, not a tween: squash/stretch tweens would cancel it. */
  blink(ms: number): void {
    this.blinker?.remove();
    this.blinker = undefined;
    this.view.setAlpha(1);
    if (ms <= 0) return;
    const n = Math.max(1, Math.round(ms / P.blinkEveryMs));
    this.blinker = this.scene.time.addEvent({
      delay: P.blinkEveryMs, repeat: n - 1,
      callback: () => this.view.setAlpha(this.blinker?.getRepeatCount() ? (this.view.alpha < 1 ? 1 : 0.25) : 1),
    });
  }

  private setSliding(on: boolean): void {
    const w = on ? B.slideW : B.w, h = on ? B.slideH : B.h;
    this.sliding = on;
    this.body.setSize(w, h).setOffset((F.w - w) / 2, F.h - h);
  }

  get box(): Box {
    const b = this.body;
    return { x: b.x, y: b.y, w: b.width, h: b.height };
  }

  /** Where x will be once Phaser moves the sprite after the scene's update; the camera follows that. */
  get steppedX(): number {
    return this.x + this.body.position.x - this.body.prevFrame.x;
  }

  standingBox(): Box {
    return { x: this.body.center.x - B.w / 2, y: this.body.bottom - B.h, w: B.w, h: B.h };
  }

  get isSliding(): boolean { return this.sliding; }

  dashing(time: number): boolean { return time < this.dashUntil; }

  /** 0 = ready, 1 = just used */
  dashCooldown(time: number): number { return Math.max(0, Math.min(1, (this.dashReady - time) / DASH.cooldownMs)); }

  reach(): Box {
    const b = this.body, s = SWINGS[this.swing];
    return { x: b.right - 4, y: b.bottom - s.top, w: s.reach + 4, h: s.top - s.bottom };
  }

  swingBox(time: number): Box | null { return time < this.swingUntil ? this.reach() : null; }

  dashBox(time: number): Box | null {
    if (!this.dashing(time)) return null;
    const b = this.body;
    return { x: b.x, y: b.y - 4, w: b.width + 10, h: b.height + 4 };
  }

  step(input: Pick<Controls, 'pressed' | 'held'>, time: number, running: boolean): void {
    if (this.dead) return;
    const body = this.body;
    // blocked.down is only reset on frames that step physics: on a faster screen it still holds just after a jump
    const onGround = this.onGround, landed = onGround && !this.wasOnGround;
    const dt = this.steppedAt < 0 ? 0 : Math.max(0, (time - this.steppedAt) / 1000);
    this.steppedAt = time;
    if (landed) this.emit(PlayerEvent.Land);
    this.wasOnGround = onGround;
    if (this.rollUntil) this.roll(time);

    if (!running) {
      this.setVelocityX(0);
      this.view.play(this.pose(time < this.hurtUntil ? 'hurt' : 'idle'), true);
      return;
    }

    if (onGround) { this.coyoteUntil = time + P.coyoteMs; this.jumping = false; this.airJumps = 1; }
    if (landed) this.boosts = 0;
    if (input.pressed('jump')) this.bufferUntil = time + P.bufferMs;
    const wantJump = time < this.bufferUntil && time < this.coyoteUntil;

    if (input.pressed('dash') && !this.sliding && time >= this.dashReady) {
      this.dashUntil = time + DASH.ms;
      this.dashReady = time + DASH.cooldownMs;
      this.dashId = nextAttackId();
      this.swingUntil = 0;
      this.jumping = false;
      body.setAllowGravity(false);
      this.setMaxVelocity(DASH.speed, P.maxFall);
      this.emit(PlayerEvent.Dash);
    }
    if (this.dashing(time)) {
      this.setVelocity(DASH.speed, 0);
      this.view.play(this.pose('dash'), true);
      return;
    }
    if (this.dashUntil) this.endDash();

    this.ride(dt, onGround, time);
    this.setVelocityX(this.speed);

    if (!this.sliding && onGround && input.held('slide') && !wantJump) {
      this.slideUntil = time + P.minSlideMs;
      this.setSliding(true);
    } else if (this.sliding) {
      const keep = onGround && !wantJump && (time < this.slideUntil || input.held('slide'));
      if (!keep && this.canStand()) this.setSliding(false);
    }

    if (wantJump && !this.sliding) {
      this.onRamp = false;
      this.setVelocityY(this.jump.jumpVel);
      this.jumping = true;
      this.bufferUntil = 0; this.coyoteUntil = 0;
      this.wasOnGround = false;
      this.emit(PlayerEvent.Jump, false);
    } else if (input.pressed('jump') && !onGround && time >= this.coyoteUntil && this.airJumps > 0) {
      this.setVelocityY(this.jump.airJumpVel);
      this.jumping = true;
      this.airJumps--;
      this.bufferUntil = 0;
      this.emit(PlayerEvent.Jump, true);
    }
    if (input.pressed('attack') && !this.sliding && time >= this.swingReady) {
      this.swingUntil = time + SWINGS[this.swing].activeMs;
      this.swingReady = time + SWINGS[this.swing].cooldownMs;
      this.swingId = nextAttackId();
      this.view.play(this.pose(this.swing));
      this.emit(PlayerEvent.Swing, this.swing);
    }

    if (this.jumping && !input.held('jump') && body.velocity.y < P.jumpCutVel) this.setVelocityY(P.jumpCutVel);

    this.gliding = this.jump.glides && !onGround && input.held('jump') && body.velocity.y > 0;
    if (this.gliding && body.velocity.y > P.glideFallCap) this.setVelocityY(P.glideFallCap);

    // a swing's anim is shorter than the swing: played again it would wind up a second time
    const v = this.view;
    if (time < this.hurtUntil) v.play(this.pose('hurt'), true);
    else if (time < this.swingUntil) { if (v.anims.getName() !== this.pose(this.swing)) v.play(this.pose(this.swing)); }
    else if (this.sliding) v.play(this.pose('slide'), true);
    else if (this.gliding) v.play(this.pose('glide'), true);
    else if (!onGround) v.play(this.pose('jump'), true);
    else if (body.velocity.x > 10) v.play(this.pose('run'), true);
    else v.play(this.pose('idle'), true);
  }

  /** A sled speeds up on the ground to its cruise; past it, it slows back down, also in the air. A burst holds its speed. */
  private ride(dt: number, onGround: boolean, time: number): void {
    const s = this.sled;
    if (!s) return;
    if (this.bursting(time)) this.speed = s.burst;
    else if (this.speed > s.cruise) this.speed = Math.max(s.cruise, this.speed - s.drain * dt);
    else if (onGround) this.speed = Math.min(s.cruise, this.speed + s.accel * dt);
  }

  /** Faster by `dv`, one more boost in a row. */
  private boost(dv: number): void {
    this.boosts++;
    this.speedUp(dv);
    this.emit(PlayerEvent.Boost, this.boosts);
  }

  private endDash(): void {
    this.dashUntil = 0;
    this.body.setAllowGravity(true);
    this.setMaxVelocity(this.topSpeed, P.maxFall);
  }

  die(): void {
    if (this.dead) return;
    this.dead = true;
    this.setVelocityX(0);
    this.body.checkCollision.none = true;
  }
}
