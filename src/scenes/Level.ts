import Phaser from 'phaser';
import { BIRD_SCREEN_X, DEPTH, TILE, WIDE, GAME_W, GAME_H, GROUND_Y, HINT_BLINK_MS, frameDt, RETRY_DELAY } from '../constants';
import Controls, { swingOf } from '../controls';
import Player from '../entities/Player';
import Pickups, { type Picked } from '../entities/Pickups';
import Enemies, { stepped, type EnemySymbol } from '../entities/Enemies';
import BossFight, { type BossStart } from '../entities/BossFight';
import Rainbow from '../entities/Rainbow';
import SledRide from '../entities/SledRide';
import Chase from '../entities/Chase';
import { birdFeedback, bossFeedback, hitFeedback } from '../entities/feedback';
import type Boss from '../entities/enemies/Boss';
import { LimeEvent, hookBoss } from '../entities/enemies/bossEvents';
import { expectMusic, playMusic } from '../audio/music';
import { musicAt } from '../story/music';
import Track from '../track/Track';
import Backdrop from '../world/Backdrop';
import { veil } from '../world/veil';
import Hillside from '../world/downhill';
import Snowfall from '../world/snowfall';
import Fx from '../fx';
import { sfx } from '../audio/sfx';
import { LEVELS, type LevelDef, type LevelId } from '../levels';
import { LevelEvent, emitLevel, until, type SayEvent } from '../events';
import type { RunLine } from '../story/characters';
import { playNext, playStep, type StepData } from '../story/flow';
import { BIOMES } from '../world/biomes';
import { SCENES } from './keys';
import { keepAwake } from '../wake';
import { textureOf, type ItemId } from '../items';
import { pauseWhenAway, setWide } from '../orientation';
import { fadeIn, leave } from './fade';
import { UI } from '../ui/colors';
import { iconOf } from '../ui/touch';
import { Wall, Web } from '../entities/enemies/Barrier';
import { Ramp } from '../entities/enemies/Snow';
import type { Box } from '../geom';
import type Enemy from '../entities/enemies/Enemy';

export interface LevelData extends StepData {
  id: LevelId;
  from?: BossStart;
}

const WORLD_W = 1e8;
const STREAK_MS = 1200;
const INVULN_MS = 1500;
const HINT = { y: GROUND_Y - 56, r: 14, blinkMs: HINT_BLINK_MS };
const FINALE = { slow: 0.3, ms: 1300 };

export default class Level extends Phaser.Scene {
  id!: LevelId;
  def!: LevelDef;
  controls!: Controls;
  player!: Player;
  phase: 'ready' | 'running' | 'cleared' | 'failed' = 'ready';
  started = false;
  collected = 0;
  lives = 0;
  chase?: Chase;
  god = false;

  step = 0;
  private bossStart?: BossStart;
  rainbow!: Rainbow;
  private track!: Track;
  private pickups!: Pickups;
  private enemies!: Enemies;
  private bossFight?: BossFight;
  private backdrop!: Backdrop;
  private veil?: Phaser.GameObjects.Rectangle;
  private ceiling?: Phaser.GameObjects.TileSprite;
  private fx!: Fx;
  /** frame deltas: pauses and hidden tabs don't count */
  private runMs = 0;
  /** physics time: it stops while paused (time.now doesn't) and slows with the finale */
  clock = 0;
  private endedAt = 0;
  private invulnUntil = 0;
  private streak = 0;
  private lastPickup = -Infinity;
  private askedToCarry = 0;
  private readonly hinted = new Set<string>();
  /** the world on screen, in its px: where what doesn't scroll goes (the camera zooms about its middle), and how much shows */
  private screen!: Box;
  private restarting = false;
  private snowfall?: Snowfall;
  private ride?: SledRide;

  constructor() { super(SCENES.Level); }

  /** seconds */
  get elapsed(): number { return this.runMs / 1000; }

  /** px from the screen's left where the bird rides */
  private get birdX(): number { return this.ride?.birdX ?? BIRD_SCREEN_X; }

  /** a sled's flow meter, 0 to 1 */
  get flow(): number { return this.ride?.flow ?? 0; }

  get birdRuns(): boolean { return this.phase === 'running' || this.phase === 'cleared'; }

  get over(): boolean { return this.phase === 'cleared' || this.phase === 'failed'; }

  readonly dev = {
    clear: () => { if (!this.over) this.clear(); },
    enemies: () => this.enemies.all,
    bosses: () => this.bossFight?.defeated ?? 0,
    layout: () => this.track.layout,
    pickups: () => this.pickups.all,
    drop: () => { if (this.def.goal) this.pickups.dropAhead(this.def.goal.item, this.player.x); },
    /** an enemy standing on the ground at `x` */
    spawn: (symbol: EnemySymbol, x: number) => this.enemies.spawn(symbol, x, GROUND_Y - TILE / 2),
  };

  init(data: LevelData): void {
    this.id = data.id;
    this.def = LEVELS[this.id];
    this.step = data.step;
    this.bossStart = data.from;
  }

  create(): void {
    keepAwake(true);
    // the run's state first: building the track already reads it
    this.collected = 0;
    this.askedToCarry = 0;
    this.hinted.clear();
    this.lives = this.def.lives ?? 0;
    this.slowMotion(1);
    this.runMs = 0;
    this.clock = 0;
    this.streak = 0;
    this.lastPickup = -Infinity;
    this.invulnUntil = 0;
    this.phase = 'ready';
    this.started = false;

    playMusic(this, musicAt(this.step));
    expectMusic(this.def.rainbowMusic ?? musicAt(this.step + 1));
    const biome = BIOMES[this.def.biome];
    this.restarting = false;
    setWide(this.game, !!this.def.wide);
    const zoom = this.def.wide ? WIDE.world : 1, { width: cw, height: ch } = this.scale.gameSize;
    this.screen = { x: (cw - cw / zoom) / 2, y: (ch - ch / zoom) / 2, w: cw / zoom, h: ch / zoom };
    const sx = this.screen.x, sy = this.screen.y;
    this.cameras.main.setZoom(zoom);
    this.backdrop = new Backdrop(this, biome, undefined, this.screen);
    const hill = this.def.sled && new Hillside(this, this.def.sled.slope, this.screen.w / 2);
    if (hill) {
      // the slope repeats the top row on the right: no lights on it
      const top = this.add.rectangle(sx, sy, this.screen.w, 1, biome.sky).setOrigin(0).setScrollFactor(0).setDepth(DEPTH.backdrop + 1);
      hill.layer(DEPTH.backdrop, [...this.backdrop.parts, top]);
    }
    this.veil = veil(this, biome, DEPTH.veil);
    this.ceiling = biome.ceiling && this.add.tileSprite(0, 0, GAME_W, this.textures.get(biome.ceiling).getSourceImage().height, biome.ceiling)
      .setOrigin(0).setScrollFactor(0).setDepth(DEPTH.ceiling);
    this.controls = new Controls(this, this.def.verbs);
    this.player = new Player(this, 48, GROUND_Y, this.def.sled);
    this.player.canStand = () => !this.track.hurts(this.player.standingBox());
    this.pickups = new Pickups(this, kind => textureOf(kind, this.collected));
    this.enemies = new Enemies(this, { player: this.player, pickups: this.pickups, loot: only => this.loot(only) }, this.screen.w);
    const scenery = hill?.layer(DEPTH.ground), cover = hill?.layer(DEPTH.drift);
    // a ramp is a kicker of the ground's snow: it slopes with the ground
    this.enemies.onSpawn = e => { this.hintFirst(e); if (e instanceof Ramp) scenery?.add(e); };
    this.track = new Track(this, biome, this.def.blocks, { pickups: this.pickups, enemies: this.enemies, scenery, cover }, this.def.intro);
    this.pickups.landOn(this.track.ground, this.track.platforms);
    this.bossFight = this.def.bosses && new BossFight(this, this.enemies, this.def.bosses, this.bossStart, s => emitLevel(this, LevelEvent.Boss, s), boss => this.onBoss(boss));
    this.fx = new Fx(this, () => this.clock);
    this.rainbow = new Rainbow(this, this.controls, this.player, this.fx);
    this.player.swing = swingOf(this.def.verbs) ?? 'peck';
    birdFeedback(this, this.player, this.fx, this.rainbow, { lands: () => this.birdRuns, snowy: biome.snowy });
    this.snowfall = biome.snowy ? new Snowfall(this, { back: DEPTH.decor - 0.5, front: DEPTH.fx + 1 }, this.screen) : undefined;

    this.physics.world.setBounds(0, -GAME_H, WORLD_W, GAME_H * 3);
    this.physics.world.setBoundsCollision(true, false, false, false);
    this.physics.add.collider(this.player, this.track.ground);
    this.physics.add.collider(this.player, this.track.platforms);
    // a wide level shows more sky above the ground
    this.cameras.main.setBounds(0, GAME_H - this.screen.h, WORLD_W, this.screen.h).startFollow(this.player, true, 1, 0, BIRD_SCREEN_X - this.screen.w / 2, 0);
    this.ride = this.def.sled && new SledRide(this, this.def.sled, this.player, { enemies: this.enemies, track: this.track, fx: this.fx, snowfall: this.snowfall }, this.screen.w, () => this.clock);
    this.chase = this.def.chase && new Chase(this, this.def.chase, { player: this.player, track: this.track, pickups: this.pickups, fx: this.fx }, this.screen.w);
    fadeIn(this, 200);
    this.track.update(0);
    if (this.def.wide) this.touchApart();

    pauseWhenAway(this, () => this.pauseRun());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (!this.restarting) setWide(this.game, false);
      this.anims.globalTimeScale = 1;   // the whole game's: left slowed, it would slow the next scenes
      this.controls.destroy();
    });
    this.scene.launch(SCENES.HUD, { level: this });
  }

  override update(_: number, delta: number): void {
    const dt = frameDt(delta);
    this.clock += stepped(this) * 1000;
    this.controls.hint = this.phase === 'running' ? this.bossFight?.hint : undefined;
    this.controls.update();
    const pressed = this.controls.anyPressed;

    const canContinue = pressed && this.time.now > this.endedAt + RETRY_DELAY;
    if (this.phase === 'cleared') {
      if (canContinue) { this.continueStory(); return; }
    } else if (this.phase === 'failed') {
      if (canContinue) { this.restartStage(); return; }
    } else if (this.phase === 'ready' && pressed) {
      this.go();
      this.controls.dropThisFrame();
    }
    this.player.step(this.over && this.ride ? this.ride.autoRide() : this.controls, this.clock, this.birdRuns);
    this.controls.dashCooldown = this.player.dashCooldown(this.clock);
    if (this.started && !this.over) this.runMs += dt * 1000;

    this.ride?.lookAhead(dt);
    // Where the camera will be this frame, not last frame's scrollX: what keeps pace with it shook when frames step physics unevenly.
    const camLeft = Math.max(0, this.player.steppedX - Math.round(this.birdX));
    if (this.phase === 'running') {
      this.bossFight?.update(this.time.now, camLeft);   // real time: the waits between bosses were tuned through the finale's slow motion
      if (this.bossFight?.beaten) this.clear();
      const chase = this.chase?.update(this.clock);
      if (chase === 'caught') this.clear();
      if (chase === 'gone') this.fail();
    }
    this.track.update(camLeft);
    this.chase?.show(camLeft, this.birdX, dt, this.started);
    if (this.snowfall) {
      const p = this.player, speed = this.birdRuns ? p.speed : 0;
      this.snowfall.update(dt, speed, !!this.def.sled && speed >= this.def.sled.max);
    }
    this.pickups.update(camLeft);
    this.backdrop.update(camLeft, dt);
    if (this.ceiling) this.ceiling.tilePositionX = Math.round(camLeft);
    this.rainbow.update(this.clock);

    if (!this.player.dead && !this.over) {
      for (const p of this.pickups.collect(this.player.body)) this.pickup(p);
      hitFeedback(this, this.fx, this.enemies.strikes(this.player, this.rainbow, this.clock, camLeft));
      const bird = this.player.box;
      if (this.ride && this.phase === 'running') { this.ride.boinkOff(bird); this.ride.plow(bird); }
      const hit = this.enemies.update(stepped(this), camLeft, this.birdRuns, bird) || this.track.hurts(bird);
      if (hit && this.phase === 'running') this.hurt();
      if (this.player.y > GAME_H + 64) this.fall();
    }
    // also on its own after the clear, throwing up snow
    if (this.ride && this.birdRuns && !this.player.dead) this.ride.sledOn();
    this.ride?.noteFeet();
  }

  /** On a wide level, the touch buttons on a camera of their own, as big as anywhere else; the main one doesn't draw them. */
  private touchApart(): void {
    const { width, height } = this.scale.gameSize, drawn = this.controls.drawn;
    const touch = this.cameras.add(0, 0, width, height).setZoom(WIDE.canvas).setOrigin(0, 0);
    this.cameras.main.ignore(drawn);
    touch.ignore(this.children.list.filter(o => !drawn.includes(o)));
    until(this, this.events, [[Phaser.Scenes.Events.ADDED_TO_SCENE, (o: Phaser.GameObjects.GameObject) => touch.ignore(o)]]);
    this.controls.zoom = WIDE.canvas;
  }

  hurt(): void {
    if (!this.canBeHurt || this.player.dead || this.over || this.clock < this.invulnUntil || this.bossFight?.allDown) return;
    if (this.player.dashing(this.clock)) return;
    if (!this.god && this.setback('hit') === 'failed') return;
    this.ride?.crash();
    this.invulnUntil = this.clock + INVULN_MS;
    this.player.hurt(this.clock, INVULN_MS);
    sfx.hurt();
    this.cameras.main.shake(120, 0.006);
  }

  pauseRun(): void {
    if (this.phase !== 'running' || this.scene.isPaused()) return;
    this.scene.pause();
    emitLevel(this, LevelEvent.Pause);
  }

  resumeRun(): void {
    if (!this.scene.isPaused()) return;
    this.controls.dropAll();
    this.scene.resume();
    emitLevel(this, LevelEvent.Resume);
  }

  private continueStory(): void {
    leave(this, () => playNext(this, this.step));
  }

  restartStage(): void {
    this.restarting = true;
    this.scene.restart({ id: this.id, step: this.step } satisfies LevelData);
  }

  quitToTitle(): void {
    playStep(this, -1);
  }

  private hintFirst(e: Enemy): void {
    const icon = e instanceof Web ? iconOf('attack', 'cleave') : e instanceof Wall ? iconOf('dash') : undefined;
    if (!icon || this.hinted.has(icon)) return;
    this.hinted.add(icon);
    const disc = this.add.circle(0, 0, HINT.r, UI.panel, 0.65).setStrokeStyle(1, UI.text, 0.5);
    const hint = this.add.container(e.x, HINT.y, [disc, this.add.image(0, 0, icon)]).setDepth(DEPTH.fx);
    this.tweens.add({ targets: hint, alpha: 0.3, duration: HINT.blinkMs, yoyo: true, repeat: -1 });
    e.once(Phaser.GameObjects.Events.DESTROY, () => hint.destroy());
  }

  private loot(kind: ItemId): boolean {
    const goal = this.def.goal;
    if (!goal || kind !== goal.item) return false;
    return this.askedToCarry++ % (goal.oneIn ?? 1) === 0;
  }

  /** with hearts, or the chase's lead */
  private get canBeHurt(): boolean { return this.lives > 0 || !!this.chase; }

  private go(): void {
    if (this.started && this.canBeHurt) { this.invulnUntil = this.clock + INVULN_MS; this.player.blink(INVULN_MS); }
    this.phase = 'running';
    this.started = true;
    emitLevel(this, LevelEvent.Go);
  }

  private pickup({ kind, image }: Picked): void {
    this.streak = this.clock - this.lastPickup < STREAK_MS ? this.streak + 1 : 0;
    this.lastPickup = this.clock;
    sfx.pickup(this.streak);
    this.fx.sparkle(image.x, image.y);
    this.tweens.add({ targets: image, y: image.y - 14, alpha: 0, scale: 1.8, angle: 0, duration: 260, ease: 'Quad.out', onComplete: () => image.destroy() });
    const chase = this.def.chase;
    if (chase && kind === chase.item) { this.ride?.burst(); return; }
    const goal = this.def.goal;
    if (!goal || kind !== goal.item) return;

    this.collected++;
    const cam = this.cameras.main;
    const { dark } = BIOMES[this.def.biome];
    if (this.veil && dark) {
      this.tweens.killTweensOf(this.veil);
      this.tweens.add({ targets: this.veil, alpha: dark.alpha * (1 - this.collected / goal.count), duration: 600 });
    }
    emitLevel(this, LevelEvent.Pickup, { item: kind, count: this.collected, goal: goal.count, x: image.x - cam.scrollX, y: image.y - cam.scrollY });
    if (this.collected >= goal.count) this.clear();
  }

  private clear(): void {
    this.phase = 'cleared';
    this.ride?.finish();
    this.endedAt = this.time.now;
    sfx.clear();
    this.fx.burst(this.player.x + 40, this.player.y - 30);
    emitLevel(this, LevelEvent.Clear, { time: this.elapsed });
  }

  private onBoss(boss: Boss<string>): void {
    bossFeedback(this, this.fx, boss);
    hookBoss(boss, [
      [LimeEvent.Shield, (n: number) => { if (n === 1) this.jjSays('boss.huh', 1500); if (n === 2) this.jjSays('boss.notWorking', 2200); }],
      [LimeEvent.Say, (e: SayEvent) => emitLevel(this, LevelEvent.Say, e)],
      [LimeEvent.Gift, () => this.gift()],
      [LimeEvent.Finished, () => this.finishingBlow()],
    ]);
  }

  private gift(): void {
    this.rainbow.give();
    if (this.def.rainbowMusic) { playMusic(this, this.def.rainbowMusic); expectMusic(musicAt(this.step + 1)); }
    const full = this.def.lives ?? 0;
    if (this.lives && this.lives < full) {
      this.lives = full;
      emitLevel(this, LevelEvent.Lives, { lives: this.lives });
    }
    sfx.gift();
    this.cameras.main.flash(180, 255, 255, 255);
    emitLevel(this, LevelEvent.Banner, { text: 'boss.orb.name', icon: 'fx.orb', ms: 2800 });
  }

  private finishingBlow(): void {
    sfx.finale();
    this.cameras.main.flash(260, 255, 255, 255);
    this.cameras.main.shake(320, 0.012);
    this.slowMotion(FINALE.slow);
    this.time.delayedCall(FINALE.ms * FINALE.slow, () => this.slowMotion(1));   // this clock runs slowed too
  }

  /** at `k` times its speed */
  private slowMotion(k: number): void {
    this.time.timeScale = k;
    this.tweens.timeScale = k;
    this.anims.globalTimeScale = k;
    this.physics.world.timeScale = 1 / k;
  }

  private jjSays(text: RunLine, ms: number): void {
    const cam = this.cameras.main, x = Math.round(this.player.x - cam.scrollX), feet = Math.round(this.player.y - cam.scrollY);
    emitLevel(this, LevelEvent.Say, { text, at: { x, top: feet - 40, bottom: feet }, ms });
  }

  /** a heart, or the chase's lead */
  private setback(kind: 'hit' | 'fall'): 'failed' | 'continues' {
    emitLevel(this, LevelEvent.Setback);
    if (!this.chase) return this.loseLife();
    return this.chase.setback(kind) ? this.fail() : 'continues';
  }

  private loseLife(): 'failed' | 'continues' {
    this.lives--;
    emitLevel(this, LevelEvent.Lives, { lives: this.lives });
    return this.lives > 0 ? 'continues' : this.fail();
  }

  private fail(): 'failed' {
    this.phase = 'failed';
    this.endedAt = this.time.now;
    this.player.hurt(this.clock, 0);
    sfx.fail();
    emitLevel(this, LevelEvent.Fail);
    return 'failed';
  }

  private fall(): void {
    if (this.player.dead) return;
    const x = this.player.x;
    this.player.die();
    this.cameras.main.shake(150, 0.01);
    this.time.delayedCall(700, () => {
      if (!this.over && this.canBeHurt && !this.god && this.setback('fall') === 'failed') return;
      this.respawn(this.track.respawnX(x));
    });
  }

  private respawn(x: number): void {
    this.player.respawn(x, GROUND_Y);
    if (this.over) return;
    this.phase = 'ready';
    emitLevel(this, LevelEvent.Ready);
  }
}
