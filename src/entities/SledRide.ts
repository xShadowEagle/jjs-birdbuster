import Phaser from 'phaser';
import { BIRD_SCREEN_X, BOINK, DEPTH, GROUND_Y, RAMP, rampRise } from '../constants';
import type Controls from '../controls';
import type { Sled } from '../levels';
import { PlayerEvent } from './Player';
import type Player from './Player';
import { stepped } from './Enemies';
import type Enemies from './Enemies';
import { FloSnowman, Ramp, Snowball, Snowman, smashable, type Smashable } from './enemies/Snow';
import type Track from '../track/Track';
import type Snowfall from '../world/snowfall';
import type Fx from '../fx';
import { sfx } from '../audio/sfx';
import { LevelEvent, emitLevel, until } from '../events';
import { label, type Label } from '../ui/text';
import { t } from '../language';
import type { TextKey } from '../texts/en';
import type { RunLine } from '../story/characters';
import { RAINBOW, UI, mix } from '../ui/colors';
import { overlaps, type Box } from '../geom';

/** The flow meter (0 to 1): what a boost (a boink, a ramp) fills, and the share a crash keeps. */
const FLOW_METER = { boost: 0.15, crashKeeps: 0.5 };
/** A word cheering a boost: px above the bird's feet, how far it rises in its `ms`, how long it pops in at `popScale` before `scale`, and px it keeps from the screen's left. */
const CHEER = { above: 66, rise: 12, ms: 800, popMs: 90, popScale: 3, scale: 2, edge: 4 };
const CHEERS: readonly TextKey[] = ['cheer.nice', 'cheer.wow', 'cheer.dayum', 'cheer.slay', 'cheer.cat'];
/** s the falling snow gusts after a boost */
const BOOST_GUST = 0.6;
/** A burst: snowmen and snowballs on screen flash `scared` every `blinkMs`, and wobble by up to `wobble` degrees in steps of `step`, `wobbleMs` ms a radian. */
const BURSTING = { scared: 0xff8aa8, blinkMs: 110, wobble: 6, wobbleMs: 60, step: 3 };
/** px behind and up from the bird's feet: where the ribbon starts, waving `wave` px high, and the stars; `outlineMs`: ms a color */
const RAINBOW_TRAIL = { back: 15, up: 10, wave: 2, waveMs: 90, starsBack: 10, starsUp: 12, outlineMs: 140 };
const AROUND = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const;
/** px round a smashed snowman's or snowball's cloud of snow is, for each px of its width */
const CLOUD_R = 0.4;
/** px before a pit's edge it jumps by itself, late enough to clear the widest at its slowest; and px over the ground it jumps again, coming down into one */
const AUTO_RIDE = { edge: 6, rescue: 20 };
/** px a sled goes for each bit of snow it throws up; times as many in a drift */
const SPRAY_PX = 1.7, DRIFT_SPRAY = 2;
/** px past a ramp's lip it still launches: a step can carry it beyond */
const LIP_SLACK = 8;
const FLO_SAYS_MS = 2600;
/** At its top speed a sled rides `px` further left on the screen, to see more ahead; it gets there at `perSec` px/s. */
const LOOK_AHEAD = { px: 40, perSec: 30 };

interface Course { enemies: Enemies; track: Track; fx: Fx; snowfall?: Snowfall }

export default class SledRide {
  /** px from the screen's left where the bird rides */
  birdX = BIRD_SCREEN_X;
  /** the bird's feet at the end of the last frame: a boink comes from above */
  private feetBefore = GROUND_Y;
  /** the flow meter, 0 to 1, as it fills */
  private flowFill = 0;
  private cheer?: { word: Label; key: TextKey; since: number };
  /** copies of the bird and the sled, a px off all round, filled with a color */
  private outline?: { box: Phaser.GameObjects.Container; bird: Phaser.GameObjects.Image[]; sled: Phaser.GameObjects.Image[] };
  /** snowmen and snowballs scared by a burst, to calm after it */
  private scared = false;
  private sprayDue = 0;
  private finished = false;
  private floSpoke = false;
  private readonly enemies: Enemies;
  private readonly track: Track;
  private readonly fx: Fx;
  private readonly snowfall?: Snowfall;

  /** `screenW`: px of the world on screen */
  constructor(private readonly scene: Phaser.Scene, private readonly sled: Sled, private readonly player: Player, course: Course,
    private readonly screenW: number, private readonly clock: () => number) {
    this.enemies = course.enemies;
    this.track = course.track;
    this.fx = course.fx;
    this.snowfall = course.snowfall;
    player.on(PlayerEvent.Boost, (boosts: number) => {
      this.cheerBoost(boosts);
      this.fillFlow();
      this.snowfall?.gust(BOOST_GUST);
      scene.cameras.main.shake(70, 0.003);
    });
    until(scene, scene.events, [[Phaser.Scenes.Events.POST_UPDATE, () => {
      const v = this.player.view, c = this.cheer;
      this.scare();
      this.burstTrail();
      if (!c) return;
      const shown = this.clock() - c.since, k = Math.min(1, shown / CHEER.ms);
      const scale = shown < CHEER.popMs ? CHEER.popScale : CHEER.scale, half = Math.round((c.word.textW * scale) / 2);
      c.word.setScale(scale).setPosition(v.x - Math.min(half, Math.round(this.birdX) - CHEER.edge), v.y - CHEER.above - Math.round(CHEER.rise * k)).setAlpha(k < 0.6 ? 1 : (1 - k) / 0.4);
      if (k === 1) { c.word.destroy(); this.cheer = undefined; }
    }]]);
  }

  /** The flow meter as shown: filling, or while the sled bursts, what's left of the burst. */
  get flow(): number {
    const left = this.player.burstLeft(this.clock());
    return left > 0 ? left : this.flowFill;
  }

  /** Its level is cleared: from now on it rides past snowmen, snowballs and ramps. */
  finish(): void {
    this.finished = true;
    this.player.airJumps = 1;
  }

  /** A cleared sled level's own presses: one jump over each pit. */
  autoRide(): Pick<Controls, 'pressed' | 'held'> {
    const p = this.player, b = p.body, { ground, pits } = this.track.layout;
    const atEdge = pits.some(pit => pit.x0 > b.x && pit.x0 - b.right < AUTO_RIDE.edge);
    // the clear can catch it in the air, about to come down into a pit
    const falling = b.velocity.y > 0 && b.bottom > GROUND_Y - AUTO_RIDE.rescue && !ground.some(g => g.x0 <= b.right && g.x1 >= b.x);
    const jump = p.onGround ? atEdge : falling;
    return { pressed: id => id === 'jump' && jump, held: id => id === 'jump' && b.velocity.y < 0 };
  }

  lookAhead(dt: number): void {
    const s = this.sled, k = Phaser.Math.Clamp((this.player.speed - s.start) / (s.max - s.start), 0, 1);
    const to = BIRD_SCREEN_X - LOOK_AHEAD.px * k, most = LOOK_AHEAD.perSec * dt;
    this.birdX = Phaser.Math.Clamp(to, this.birdX - most, this.birdX + most);
    this.scene.cameras.main.setFollowOffset(Math.round(this.birdX) - this.screenW / 2, 0);
  }

  /** A full flow meter, or a golden bauble: what the meter had stays for after. */
  burst(): void {
    const v = this.player.view;
    this.player.burst(this.clock());
    this.cheerBoost(1, 'cheer.burst');
    this.fx.shower(v.x, v.y - 14, 28);
    sfx.gift();
    this.scene.cameras.main.shake(200, 0.006);
  }

  /** The rider rolls over, and the flow meter keeps a share. What it ran into is done with: the hop after would end on its head, a boink. */
  crash(): void {
    for (const e of this.enemies.all) {
      if (!smashable(e) || !overlaps(e.box, this.player.box)) continue;
      e.spend();
      if (e instanceof FloSnowman) this.floSays('chase.crashed');
    }
    this.player.crash(this.clock());
    this.flowFill *= FLOW_METER.crashKeeps;
  }

  /** Landing on a snowman's head, or on a snowball, bounces the sled's bird off it. */
  boinkOff(bird: Box): void {
    if (this.player.body.velocity.y <= 0) return;
    // wider than what crashes it: a snowball rolls into the bird after this, in the same frame
    const reach = { ...bird, x: bird.x - BOINK.beside, w: bird.w + 2 * BOINK.beside };
    const top = this.enemies.all.find((e): e is Smashable => smashable(e) && overlaps(e.box, reach) && this.feetBefore <= e.box.y + BOINK.deep);
    if (top) this.bounceOff(top);
  }

  private bounceOff(top: Smashable): void {
    top.boink();
    this.player.boink();
    sfx.boink();
    if (top instanceof Snowball) this.snowCloud(top, top.x, top.y);
    else this.fx.spray(top.x, top.box.y, 6);
    if (!(top instanceof FloSnowman)) return;
    this.floSays('chase.trampoline');
    this.burst();
  }

  private floSays(text: RunLine): void {
    this.floSpoke = true;
    emitLevel(this.scene, LevelEvent.Say, { text, at: 'top', ms: FLO_SAYS_MS });
  }

  /** Bursting, the sled plows through snowmen and snowballs. */
  plow(bird: Box): void {
    if (!this.player.bursting(this.clock())) return;
    for (const e of this.enemies.all) {
      if (!smashable(e) || !overlaps(e.box, bird)) continue;
      if (e instanceof FloSnowman) { this.bounceOff(e); continue; }
      e.clearTint().setAngle(0);
      e.smash();
      sfx.pop();
      sfx.bonk();
      const { x, y } = e.getCenter();
      this.snowCloud(e, x, y);
      this.fx.shower(x, y, 14);
      this.scene.cameras.main.shake(90, 0.005);
      this.cheerBoost(1);
    }
  }

  /** Up a ramp, faster on ice, slower in a drift, and snow thrown up on the ground, the more the faster (and in a drift, more). */
  sledOn(): void {
    const p = this.player, sled = this.sled, dt = stepped(this.scene);
    if (this.finished) p.onRamp = false;
    else {
      if (!this.floSpoke && this.enemies.all.some(e => e instanceof FloSnowman && p.body.x > e.box.x + e.box.w)) this.floSays('chase.forgot');
      if (this.rideRamp()) return;
    }
    if (!p.onGround) return;
    const patch = this.track.patchAt(p.x);
    if (patch === 'ice') p.speedUp(sled.ice * dt);
    if (patch === 'drift') p.speed = Math.max(sled.start, p.speed - sled.drift * dt);
    // the faster, the more for each px
    this.sprayDue += ((patch === 'drift' ? DRIFT_SPRAY : 1) * dt * p.speed * p.speed) / sled.cruise / SPRAY_PX;
    const n = Math.floor(this.sprayDue);
    if (n) { this.sprayDue -= n; this.fx.wake(p.x - 14, p.y, n, p.speed); }
  }

  noteFeet(): void { this.feetBefore = this.player.body.bottom; }

  /** `key`: the word; by default one at random, not the last one */
  private cheerBoost(boosts: number, key = this.freshCheer()): void {
    this.cheer?.word.destroy();
    const text = boosts > 1 ? t('cheer.chain', { word: t(key), n: boosts }) : t(key);
    this.cheer = { word: label(this.scene, 0, 0, text, { color: UI.gold }).setDepth(DEPTH.fx), key, since: this.clock() };
  }

  private freshCheer(): TextKey {
    const fresh = CHEERS.filter(k => k !== this.cheer?.key);
    return fresh[Math.floor(Math.random() * fresh.length)];
  }

  private fillFlow(): void {
    if (this.player.bursting(this.clock())) return;
    this.flowFill = Math.min(1, this.flowFill + FLOW_METER.boost);
    if (this.flowFill < 1) return;
    this.flowFill = 0;
    this.burst();
  }

  private burstTrail(): void {
    const v = this.player.view, T = RAINBOW_TRAIL, now = this.clock();
    if (!this.player.bursting(now)) {
      if (!this.outline) return;
      this.fx.ribbon();
      this.outline.box.destroy();
      this.outline = undefined;
      return;
    }
    // as often at any frame rate: only when the bird has moved
    if (stepped(this.scene) > 0) {
      this.fx.aura(v.x - T.starsBack, v.y - T.starsUp);
      this.fx.ribbon({ x: v.x - T.back, y: v.y - T.up + Math.round(Math.sin(now / T.waveMs) * T.wave) });
    }
    const sled = this.player.sledView!;
    if (!this.outline) {
      const copies = () => AROUND.map(() => this.scene.add.image(0, 0, sled.texture.key).setTintMode(Phaser.TintModes.FILL));
      const bird = copies(), under = copies();
      for (const c of under) c.setOrigin(sled.originX, sled.originY);
      // one container, so the hillside moves the outline as one with the bird
      this.outline = { box: this.scene.add.container(0, 0, [...under, ...bird]).setDepth(DEPTH.player - 0.2), bird, sled: under };
    }
    const k = now / T.outlineMs, i = Math.floor(k) % RAINBOW.length, tint = mix(RAINBOW[i], RAINBOW[(i + 1) % RAINBOW.length], k % 1);
    const { box, bird, sled: under } = this.outline;
    box.setPosition(v.x, v.y);
    AROUND.forEach(([dx, dy], n) => {
      bird[n].setTexture(v.texture.key, v.frame.name).setOrigin(v.originX, v.originY).setFlipX(v.flipX).setAngle(v.angle).setPosition(dx, dy).setTint(tint);
      under[n].setPosition(dx + sled.x - v.x, dy + sled.y - v.y).setTint(tint);
    });
  }

  /** While a sled bursts, what it can smash flashes and trembles; after, it calms down. */
  private scare(): void {
    const now = this.clock(), on = this.player.bursting(now) && !this.finished;
    if (!on && !this.scared) return;
    this.scared = on;
    const blink = Math.floor(now / BURSTING.blinkMs) % 2 === 1, wobble = Math.round((Math.sin(now / BURSTING.wobbleMs) * BURSTING.wobble) / BURSTING.step) * BURSTING.step;
    for (const e of this.enemies.all) {
      if (!smashable(e) || e instanceof FloSnowman) continue;
      if (on && blink) e.setTint(BURSTING.scared); else e.clearTint();
      if (e instanceof Snowman) e.setAngle(on ? wobble : 0);
    }
  }

  private snowCloud(e: Smashable, x: number, y: number): void { this.fx.snowBurst(x, y, e.displayWidth * CLOUD_R); }

  /** Riding onto a ramp, or coming down on its face, it rides up it, and off its lip it launches. True while it's on one. */
  private rideRamp(): boolean {
    const p = this.player, riding = p.onRamp, b = p.body;
    p.onRamp = false;
    for (const e of this.enemies.all) {
      if (!(e instanceof Ramp)) continue;
      const u = e.along(b.x + b.width / 2);
      if (u < 0 || u > RAMP.face + LIP_SLACK) continue;
      if (u >= RAMP.face) {
        if (!riding) continue;
        p.rampUp();
        return true;
      }
      const feet = GROUND_Y + 1 - rampRise(u);
      if (!riding && (b.velocity.y < 0 || b.bottom < feet - 1)) continue;
      p.rideUp(feet, -(rampRise(u + 1) - rampRise(u)) * p.speed);
      return true;
    }
    return false;
  }
}
