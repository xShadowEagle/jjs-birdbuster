import Phaser from 'phaser';
import { CAT_TREE_TOP, DEPTH, GAME_H, GAME_W, GROUND_Y, RETRY_DELAY, frameDt } from '../constants';
import { HELD_BEATS, HOLD_BEATS, SNEEZE_LEAD, SONGS, chartOf, hertz, oomPah, type ChartNote, type ChordName, type Lane, type SongDef, type SongId } from '../songs';
import { BIOMES } from '../world/biomes';
import Backdrop from '../world/Backdrop';
import { groundStrip } from '../world/ground';
import { expectMusic, stopMusic } from '../audio/music';
import { musicAt } from '../story/music';
import { playNext, playStep, type StepData } from '../story/flow';
import { SCENES } from './keys';
import { fadeIn, leave } from './fade';
import { keepAwake } from '../wake';
import { freezeWhileBlocked, pauseWhenAway, setUpright } from '../orientation';
import { label, snapToPixels, type Label } from '../ui/text';
import { wrapText } from '../ui/font';
import { UI } from '../ui/colors';
import { PauseMenu, pauseButton } from '../ui/PauseMenu';
import NoteLanes, { HEAD, LEAD, NOTE } from '../ui/NoteLanes';
import Petting, { tiltCat } from './Petting';
import { t } from '../language';
import { binding, onPress, pressTo, type KeyName } from '../controls';
import { isTouchScreen } from '../device';
import { BREATH_EVERY, sfx } from '../audio/sfx';
import { throwBit } from '../fx';
import { anim, tex } from '../assets/keys';

interface SongData extends StepData { id: SongId }

export interface Note extends ChartNote {
  /** s from the first beat */
  t: number;
  /** s: until when a held note is held */
  end: number;
  hold: boolean;
  result?: 'hit' | 'miss';
  holding?: boolean;
  /** s: when a held note was let go of too soon */
  dropAt?: number;
}

/** the landscape screen turned on its side */
const W = GAME_H, H = GAME_W;
const GROUND = H - (GAME_H - GROUND_Y);
/** screen px: the way home goes left */
const BOBO = { x: 38, y: GROUND - 12 }, TREE_X = 112, FLO_X = 154;
/** px from Bobo's x and feet to his beak */
const BEAK = { x: 12, y: -26 };
/** `say`: its words' middle, clear of his hat, the left ring and the cat tree; `popMs`: the last one is big this long; `hat`: ui.santa_hat's top left from his x and feet, hopping `up` px in `ms`, and back */
const SNEEZE = { say: { x: 42, y: BOBO.y - 60 }, popMs: 130, puffs: 10, hat: { x: -5, y: -40, up: 10, ms: 130 } };
const CAT_Y = GROUND - CAT_TREE_TOP;
/** Snow Flo's steps kick up behind him as he pushes left: bits a step; px/s along and up, at least and at most; and px/s² it falls at. */
const KICK = { x: FLO_X + 9, n: 3, along: [45, 95], up: [20, 60], fall: 320 } as const;
/** s: how far off the beat a press still hits, and how early a held note may be let go of */
const WINDOW = 0.16, LET_GO = 0.25;
/** of 100: the level that wakes the cat, what a miss, a stray press or a note let go of too soon adds, what a sung note takes off; decay: per s */
const NOISE = { wake: 80, miss: 16, stray: 6, drop: 8, hit: 4, decay: 3 };
/** after a petting, the noise is this share of the wake level, times the share of strokes that weren't good */
const NOISE_KEPT = 0.5;
/** ms the song waits after the petting */
const AFTER_PETTING_MS = 900;
/** s the clock starts before the first beat, for the first note to fall in; a longer bar's count-in starts it earlier */
const LEAD_IN = LEAD + 0.4;
const LANE_KEYS: Record<Lane, KeyName[]> = { 0: ['LEFT', 'A'], 1: ['RIGHT', 'D'] };
const PANEL_Y = 110;
const METER_COLOR = { calm: 0x8adc5a, stirring: UI.gold, waking: 0xe85a4a };

export default class Song extends Phaser.Scene {
  id!: SongId;
  def!: SongDef;
  step = 0;
  phase: 'ready' | 'singing' | 'petting' | 'cleared' | 'failed' = 'ready';
  noise = 0;
  /** s since the first beat: it stands still while the cat is petted */
  now = 0;
  notes: Note[] = [];
  private spb = 1;
  private length = 0;
  private chords: ChordName[] = [];
  private nextBeat = 0;
  /** px the group has gone, leftward */
  private dist = 0;
  /** how many times he has sneezed, and how many breaths of the next one he has taken */
  private sneezed = 0;
  private breaths = 0;
  private sneezeWord?: Label;
  private waitUntil = 0;
  private endedAt = 0;
  private restarting = false;
  private petted = 0;
  /** what holds each lane down: keys and pointers */
  private holders: Record<Lane, Set<string>> = { 0: new Set(), 1: new Set() };
  /** what cuts each sung note short */
  private voices = new Map<Note, () => void>();
  private backdrop!: Backdrop;
  private ground!: Phaser.GameObjects.TileSprite;
  private flo!: Phaser.GameObjects.Sprite;
  private cat!: Phaser.GameObjects.Sprite;
  private bobo!: Phaser.GameObjects.Sprite;
  private hatHop?: { image: Phaser.GameObjects.Image; lift: number };
  private snowPuff!: Phaser.GameObjects.Particles.ParticleEmitter;
  private snowBits!: Phaser.GameObjects.Particles.ParticleEmitter;
  private lanes!: NoteLanes;
  private petting!: Petting;
  private meter!: Phaser.GameObjects.Graphics;
  private pauseMenu!: PauseMenu;
  /** time.now when it was paused */
  private pausedAt = 0;
  private panel?: Phaser.GameObjects.Container;

  constructor() { super(SCENES.Song); }

  readonly dev = {
    clear: () => { if (this.phase !== 'cleared' && this.phase !== 'failed') this.clear(); },
    /** the petting ring is where a press makes a good stroke */
    near: () => this.phase === 'petting' && this.petting.near(),
    /** Flo back on the ground behind the tree, after a petting */
    floDown: () => !this.petting.floUp && this.flo.x === FLO_X && this.flo.y === GROUND,
  };

  init(data: SongData): void {
    this.id = data.id;
    this.def = SONGS[data.id];
    this.step = data.step;
  }

  create(): void {
    setUpright(this.game, true);
    this.restarting = false;
    keepAwake(true);
    this.phase = 'ready';
    this.noise = this.dist = this.petted = this.waitUntil = 0;
    this.sneezed = this.breaths = 0;
    this.sneezeWord = undefined;
    this.hatHop = undefined;
    this.panel = undefined;
    // Phaser doesn't reset it when the scene starts again
    this.time.paused = false;
    this.holders = { 0: new Set(), 1: new Set() };
    this.voices = new Map();
    const chart = chartOf(this.def);
    this.spb = 60 / this.def.bpm;
    this.now = -Math.max(LEAD_IN, this.def.meter * this.spb);
    this.length = chart.beats * this.spb;
    this.chords = chart.chords;
    this.nextBeat = -this.def.meter;
    this.notes = chart.notes.map(n => ({ ...n, t: n.at * this.spb, end: (n.at + Math.min(n.beats, HELD_BEATS)) * this.spb, hold: n.beats >= HOLD_BEATS }));

    stopMusic();
    expectMusic(musicAt(this.step + 1));
    const biome = BIOMES[this.def.biome];
    this.backdrop = new Backdrop(this, biome);
    this.ground = groundStrip(this, biome, 0, W, undefined, GROUND).setDepth(DEPTH.ground);
    this.add.image(TREE_X, GROUND + 1, tex('prop.cat_tree')).setOrigin(0.5, 1).setDepth(DEPTH.player);
    this.cat = this.add.sprite(TREE_X, CAT_Y, tex('char.cat')).setOrigin(0.5, 1).setDepth(DEPTH.player).play(anim('cat_sleep'));
    this.flo = this.add.sprite(FLO_X, GROUND, tex('char.flo_xmas')).setOrigin(0.5, 1).setFlipX(true).setDepth(DEPTH.player).play(anim('flo_xmas_idle'));
    this.bobo = this.add.sprite(BOBO.x, BOBO.y, tex('char.bird_hat')).setOrigin(0.5, 1).setDepth(DEPTH.player).play(anim('hat_glide'));
    this.snowPuff = this.add.particles(0, 0, tex('fx.snow_puff'), {
      emitting: false, lifespan: { min: 300, max: 600 }, speed: { min: 40, max: 110 }, angle: { min: -40, max: 25 },
      scale: { start: 1.2, end: 0.3 }, alpha: { start: 0.9, end: 0 }, gravityY: 60,
    }).setDepth(DEPTH.fx);
    this.snowBits = this.add.particles(0, 0, tex('fx.snow_bits'), { emitting: false, frame: [0, 0, 1, 1, 2], gravityY: KICK.fall }).setDepth(DEPTH.player + 0.1);
    this.flo.on(Phaser.Animations.Events.ANIMATION_UPDATE, (a: Phaser.Animations.Animation, f: Phaser.Animations.AnimationFrame) => {
      if (a.key === anim('flo_xmas_push') && f.index % 2) this.kickSnow();
    });
    this.lanes = new NoteLanes(this);
    this.petting = new Petting(this, this.flo, this.cat, { treeX: TREE_X, catY: CAT_Y, ground: GROUND, floX: FLO_X }, good => this.afterPetting(good));
    this.meter = this.add.graphics().setDepth(DEPTH.controls);
    const pauseBtn = pauseButton(this, () => this.pause()).setDepth(DEPTH.controls);
    this.pauseMenu = new PauseMenu(this, {
      w: W, h: H, depth: DEPTH.controls + 1, button: pauseBtn, resume: () => this.resume(), toTitle: () => this.quitToTitle(),
      keys: [[t('pause.keys.sing'), `${t('key.left')}, ${t('key.right')}`]],
    });
    this.place(0);
    const help = isTouchScreen() ? t('song.help.tap') : t('song.help.key', { left: t('key.left'), right: t('key.right') });
    this.showPanel([[t(this.def.name), 2], [t('song.goal')], [help], [t('song.help.hold')], [pressTo('run')]]);

    const keyboard = this.input.keyboard!;
    for (const lane of [0, 1] as const) {
      for (const k of LANE_KEYS[lane]) {
        onPress(this, [k], () => { if (!this.paused) this.down(lane, k); });
        keyboard.on(`keyup-${k}`, () => this.up(lane, k));
      }
    }
    onPress(this, [...binding('jump').keys, 'ENTER'], () => this.press());
    onPress(this, ['P'], () => (this.paused ? this.resume() : this.pause()));
    onPress(this, ['ESC'], () => (this.paused ? this.resume() : this.pausable ? this.pause() : this.quitToTitle()));
    // not on the pause button or the menu
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (!this.paused && !over.length) this.down(p.x < W / 2 ? 0 : 1, `p${p.id}`);
    });
    for (const event of [Phaser.Input.Events.POINTER_UP, Phaser.Input.Events.POINTER_UP_OUTSIDE]) {
      this.input.on(event, (p: Phaser.Input.Pointer) => { this.up(0, `p${p.id}`); this.up(1, `p${p.id}`); });
    }
    pauseWhenAway(this, () => this.pause());
    freezeWhileBlocked(this);
    // after the freeze's own: turning back would resume this scene as it stops
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.hush(); if (!this.restarting) setUpright(this.game, false); });
    fadeIn(this, 200);
  }

  override update(_: number, delta: number): void {
    if (this.paused) return;
    const dt = frameDt(delta), moving = this.phase === 'singing' && this.time.now >= this.waitUntil;
    if (!this.petting.floUp) this.flo.play(moving ? anim('flo_xmas_push') : anim('flo_xmas_idle'), true);
    if (moving) {
      this.now += dt;
      this.dist += this.def.speed * dt;
      this.accompany();
      this.judgeLate();
      this.sneeze();
      this.noise = Math.max(0, this.noise - NOISE.decay * dt);
      if (this.phase === 'singing' && this.noise >= NOISE.wake) this.startPetting();
      if (this.phase === 'singing' && this.now >= this.length) this.clear();
    }
    if (this.phase === 'petting') this.petting.update();
    this.place(dt);
    this.lanes.draw(this.notes, this.now, this.phase === 'petting', lane => this.holders[lane].size > 0);
    this.drawMeter();
  }

  private quitToTitle(): void { leave(this, () => playStep(this, -1)); }

  /** A lane pressed by a key or a pointer: a note sung, while the song runs; else a press. */
  private down(lane: Lane, by: string): void {
    if (this.phase !== 'singing') { this.press(); return; }
    const held = this.holders[lane].size;
    this.holders[lane].add(by);
    if (!held && this.time.now >= this.waitUntil) this.strike(lane);
  }

  private up(lane: Lane, by: string): void {
    if (!this.holders[lane].delete(by) || this.holders[lane].size) return;
    const n = this.notes.find(n => n.lane === lane && n.holding);
    if (!n) return;
    n.holding = false;
    if (this.now >= n.end - LET_GO) return;
    n.dropAt = this.now;
    this.hush(n);
    this.stir(NOISE.drop);
  }

  private stir(noise: number): void { this.noise = Math.min(100, this.noise + noise); }

  /** Cuts a sung note short, or all of them. */
  private hush(n?: Note): void {
    for (const [note, stop] of this.voices) if (!n || note === n) { stop(); this.voices.delete(note); }
  }

  /** A held note that's cut short here still counts as sung. */
  private endHeld(): void {
    for (const n of this.notes) n.holding = false;
    this.hush();
  }

  get paused(): boolean { return this.pauseMenu.shown; }

  private get pausable(): boolean { return this.phase === 'singing' || this.phase === 'petting'; }

  pause(): void {
    if (this.paused || !this.pausable) return;
    this.pausedAt = this.time.now;
    this.holders = { 0: new Set(), 1: new Set() };
    this.endHeld();
    this.pauseMenu.show(true);
    this.freezeActors(true);
  }

  resume(): void {
    if (!this.paused) return;
    // what's timed on the scene's clock waits too: it went on meanwhile
    const away = this.time.now - this.pausedAt;
    this.waitUntil += away;
    this.petting.postpone(away);
    this.lanes.postpone(away);
    this.pauseMenu.show(false);
    this.freezeActors(false);
  }

  private freezeActors(on: boolean): void {
    for (const s of [this.flo, this.cat, this.bobo]) if (on) s.anims.pause(); else s.anims.resume();
    for (const e of [this.snowPuff, this.snowBits]) if (on) e.pause(); else e.resume();
  }

  /** a stroke, or the start, the next step or a retry */
  private press(): void {
    if (this.paused) { this.resume(); return; }
    const ready = this.time.now > this.endedAt + RETRY_DELAY;
    if (this.phase === 'ready') { this.phase = 'singing'; this.showPanel([]); }
    else if (this.phase === 'petting') this.petting.press();
    else if (this.phase === 'cleared' && ready) leave(this, () => playNext(this, this.step));
    else if (this.phase === 'failed' && ready) {
      this.restarting = true;
      this.scene.restart({ id: this.id, step: this.step } satisfies SongData);
    }
  }

  /** The lane's next note, if it's on the ring: JJ sings it. */
  private strike(lane: Lane): void {
    const n = this.notes.find(n => n.lane === lane && !n.result && Math.abs(n.t - this.now) <= WINDOW);
    if (!n) {
      const next = this.notes.find(n => n.lane === lane && !n.result);
      sfx.sour(hertz(next?.pitch ?? 60));
      this.stir(NOISE.stray);
      this.lanes.flash(lane, 'missed');
      return;
    }
    n.result = 'hit';
    n.holding = n.hold;
    this.voices.set(n, sfx.sing(hertz(n.pitch), n.beats * this.spb));
    this.noise = Math.max(0, this.noise - NOISE.hit);
    this.lanes.flash(lane, 'sung');
    this.singToCat();
  }

  private judgeLate(): void {
    for (const n of this.notes) {
      if (n.t > this.now) break;
      if (n.holding && this.now >= n.end) n.holding = false;
      if (n.result || this.now <= n.t + WINDOW) continue;
      n.result = 'miss';
      this.stir(NOISE.miss);
      tiltCat(this, this.cat, { angle: { from: -6, to: 0 }, duration: 160 });
    }
  }

  /** the oom-pah-pah under the tune, a beat at a time, from the count-in */
  private accompany(): void {
    while (this.nextBeat <= this.now / this.spb && this.nextBeat * this.spb < this.length) {
      const beat = oomPah(this.chords, this.def.meter, this.nextBeat++);
      if ('oom' in beat) sfx.oom(hertz(beat.oom));
      else sfx.pah(hertz(beat.pah[0]), hertz(beat.pah[1]));
    }
  }

  /** Bobo's sneezes: breaths first, then it lands on its beat. */
  private sneeze(): void {
    if (this.sneezed >= this.def.sneezes.length) return;
    const at = this.def.sneezes[this.sneezed] * this.spb, since = this.now - (at - SNEEZE_LEAD);
    if (this.breaths < 3 && since >= this.breaths * BREATH_EVERY) {
      if (!this.breaths++) sfx.sneezeIn();
      this.saySneeze(false);
    }
    if (this.now < at) return;
    this.sneezed++;
    this.breaths = 0;
    sfx.sneeze();
    this.saySneeze(true);
    this.snowPuff.explode(SNEEZE.puffs, this.bobo.x + BEAK.x, this.bobo.y + BEAK.y);
    this.hopHat();
    this.cameras.main.shake(120, 0.006);
    this.tweens.add({ targets: this.bobo, angle: { from: -14, to: 0 }, duration: 220 });
    this.noise = Math.max(this.noise, NOISE.wake);
    this.startPetting();
  }

  /** A breath's word over his head, or the `last`, the sneeze's, in place of the one before: it hops in, and fades. The last pops in big, then settles. */
  private saySneeze(last: boolean, settled = false): void {
    this.sneezeWord?.destroy();
    const { x, y } = SNEEZE.say, big = last && !settled;
    const w = label(this, x, y, last ? t('song.sneeze.out') : t('song.sneeze.in'), { origin: 0.5, scale: big ? 2 : 1, color: last ? UI.gold : UI.text }).setDepth(DEPTH.controls), top = w.y;
    this.sneezeWord = w;
    if (big) this.time.delayedCall(SNEEZE.popMs, () => this.saySneeze(true, true));
    if (!settled) this.tweens.add({ targets: w, y: { from: top + 5, to: top }, duration: 90, ease: 'Quad.out', onUpdate: snapToPixels });
    this.tweens.add({ targets: w, alpha: 0, delay: last ? 900 : 500, duration: 200 });
  }

  private kickSnow(): void {
    const { Between, FloatBetween } = Phaser.Math;
    for (let i = 0; i < KICK.n; i++) throwBit(this.snowBits, KICK.x + Between(-3, 3), GROUND, FloatBetween(...KICK.along), FloatBetween(...KICK.up));
  }

  /** His Santa hat hops off his head and back: on its own while it's up, Bobo without it. */
  private hopHat(): void {
    const image = this.add.image(0, 0, tex('ui.santa_hat')).setOrigin(0).setDepth(DEPTH.player + 0.1), hop = { image, lift: 0 };
    this.hatHop = hop;
    this.bobo.play(anim('glide'));
    this.tweens.add({
      targets: hop, lift: SNEEZE.hat.up, duration: SNEEZE.hat.ms, yoyo: true, ease: 'Quad.out',
      onComplete: () => { image.destroy(); this.hatHop = undefined; this.bobo.play(anim('hat_glide')); },
    });
  }

  private startPetting(): void {
    this.phase = 'petting';
    this.endHeld();
    // a beat back, so the song doesn't go on with a note already on its ring
    this.now -= this.spb;
    const how = isTouchScreen() ? t('song.pet.tap') : t('song.pet.key', { key: binding('jump').label });
    this.showPanel(this.petted++ ? [[t('song.pet')]] : [[t('song.pet')], [how]]);
    this.petting.start();
  }

  /** `good`: the share of strokes that were; none wakes the cat */
  private afterPetting(good: number): void {
    if (!good) { this.wake(); return; }
    this.noise = NOISE.wake * (1 - good) * NOISE_KEPT;
    this.phase = 'singing';
    this.petting.climbDown();
    this.waitUntil = this.time.now + AFTER_PETTING_MS;
    this.showPanel([]);
  }

  private wake(): void {
    this.phase = 'failed';
    this.endedAt = this.time.now;
    this.cat.play(anim('cat_sit'));
    this.tweens.add({ targets: this.cat, y: CAT_Y - 10, duration: 160, yoyo: true, ease: 'Quad.out' });
    sfx.fail();
    this.showPanel([[t('song.woke'), 2], [pressTo('restart')]]);
  }

  private clear(): void {
    this.phase = 'cleared';
    this.endedAt = this.time.now;
    sfx.clear();
    this.showPanel([[t('panel.clear', { level: t(this.def.name) }), 2], [pressTo('continue')]]);
  }

  private place(dt: number): void {
    // they stay where they are on the screen: the way home goes by under them
    this.backdrop.update(-this.dist, dt);
    this.ground.tilePositionX = Math.round(-this.dist);
    this.bobo.setY(BOBO.y + Math.round(Math.sin(this.time.now / 300) * 2));
    if (this.hatHop) {
      // on his head as it tilts
      const b = this.bobo, dx = SNEEZE.hat.x, dy = SNEEZE.hat.y - this.hatHop.lift, cos = Math.cos(b.rotation), sin = Math.sin(b.rotation);
      this.hatHop.image.setPosition(b.x + Math.round(dx * cos - dy * sin), b.y + Math.round(dx * sin + dy * cos)).setRotation(b.rotation);
    }
  }

  /** A gold note from Bobo's beak to the cat. */
  private singToCat(): void {
    const note = this.add.image(this.bobo.x + BEAK.x, this.bobo.y + BEAK.y, tex('ui.note'), NOTE.gold).setDisplayOrigin(HEAD.x, HEAD.y).setDepth(DEPTH.fx);
    this.tweens.add({
      targets: note, x: TREE_X - 4, y: CAT_Y - 16, alpha: { from: 1, to: 0 }, duration: 800, ease: 'Sine.out',
      onComplete: () => note.destroy(),
    });
  }

  private drawMeter(): void {
    const w = 90, x = Math.round((W - w) / 2), y = 5;
    const color = this.noise >= NOISE.wake * 0.75 ? METER_COLOR.waking : this.noise >= NOISE.wake * 0.4 ? METER_COLOR.stirring : METER_COLOR.calm;
    this.meter.clear().fillStyle(UI.panel, 0.8).fillRect(x - 1, y - 1, w + 2, 7);
    this.meter.fillStyle(color).fillRect(x, y, Math.round((w * this.noise) / 100), 5);
    this.meter.fillStyle(0xffffff, 0.6).fillRect(x + Math.round((w * NOISE.wake) / 100), y - 1, 1, 7);
  }

  /** Lines across the middle, each with its scale, wrapped to fit; none: hidden. */
  private showPanel(lines: [string, number?][]): void {
    this.panel?.destroy();
    this.panel = undefined;
    if (!lines.length) return;
    let y = PANEL_Y;
    const labels = lines.flatMap(([text, scale = 1]) => wrapText(text, (W - 32) / scale).map(line => {
      const l = label(this, W / 2, y, line, { scale, origin: [0.5, 0], color: scale > 1 ? UI.gold : UI.text });
      y += l.textH + 6;
      return l;
    }));
    const bg = this.add.rectangle(W / 2, PANEL_Y - 6, Math.max(...labels.map(l => l.textW)) + 24, y - PANEL_Y + 6, UI.panel, 0.75).setOrigin(0.5, 0);
    this.panel = this.add.container(0, 0, [bg, ...labels]).setDepth(DEPTH.controls);
  }
}
