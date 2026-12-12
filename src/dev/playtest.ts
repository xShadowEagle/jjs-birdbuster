import type Phaser from 'phaser';
import { CHAPTER_IDS, FLOW, chapterSteps, continueAt, firstStep, restartAt, sceneOf, stepOf, type FlowScene } from '../story/flow';
import { LEVELS, type LevelId } from '../levels';
import { SCENES } from '../scenes/keys';
import { LevelEvent, until, type SayEvent } from '../events';
import { PlayerEvent } from '../entities/Player';
import type Level from '../scenes/Level';
import type Cutscene from '../scenes/Cutscene';
import type Credits from '../scenes/Credits';
import type Song from '../scenes/Song';
import type { Note } from '../scenes/Song';
import type { Lane } from '../songs';
import { language } from '../language';
import { EN } from '../texts/en';
import type { CutsceneId } from '../story/cutscenes';
import type { Beat } from '../story/cutscene';
import type Controls from '../controls';
import type { KeyName } from '../controls';
import { Shockwave } from '../entities/enemies/Gray';
import { Feather } from '../entities/enemies/Teal';
import Lime, { Slash } from '../entities/enemies/Lime';
import { Needle } from '../entities/enemies/Kaktu';
import Archid from '../entities/enemies/Archid';
import Fae, { Spark } from '../entities/enemies/Fae';
import type Enemy from '../entities/enemies/Enemy';
import { BIRD_BOX, BOINK, GROUND_Y, PLAYER, SLED_JUMP } from '../constants';
import { Wall } from '../entities/enemies/Barrier';
import { FloSnowman, ROLL_VX, Ramp, Smashable, Snowball, Snowman } from '../entities/enemies/Snow';
import { isSoundMuted, setSoundMuted } from '../audio/settings';
import { SAVE_KEY, saveBeaten, saveStepId, savedBeaten, savedStepId } from '../save';
import { overlaps } from '../geom';
import { ignoreOrientation } from '../orientation';
import TracksPuzzle from '../ui/TracksPuzzle';
import { PUZZLE, type TrackKind } from '../puzzle';

const FRAME_MS = 1000 / 60;

export interface LevelRun { id: LevelId; ok: boolean; line: string }
export interface Check { name: string; ok: boolean; detail: string }

/** Tweens run on Date.now(), so that follows the stepped clock until release(). */
class Stepper {
  private t = performance.now();
  private readonly realDateNow = Date.now;
  private readonly wasRunning: boolean;
  private readonly wasMuted = isSoundMuted();
  private readonly wasAt = CHAPTER_IDS.map(c => [c, savedStepId(c)] as const);
  private readonly wasBeaten = savedBeaten();

  constructor(readonly game: Phaser.Game) {
    this.wasRunning = game.loop.running;
    game.loop.sleep();
    const offset = Date.now() - this.t;
    Date.now = () => Math.round(offset + this.t);
    setSoundMuted(true, false);
    ignoreOrientation(true);
  }

  frames(n: number, until?: () => boolean): number {
    const { game } = this;
    for (let i = 0; i < n; i++) {
      if (until?.()) return i;
      this.t += FRAME_MS;
      game.loop.now = game.loop.time = this.t;
      game.headlessStep(this.t, FRAME_MS);
      // cameras follow (and shake) in preRender, which headlessStep skips
      for (const s of game.scene.getScenes(true)) s.cameras.main.preRender();
    }
    return until?.() ? n - 1 : n; // true after the last step still counts as reached in time
  }

  start(index: number): FlowScene {
    const scenes = this.game.scene;
    this.frames(1);                                      // let queued scene operations (a pause, a resume) settle first
    restartAt(this.game, index);
    const scene = scenes.getScene<FlowScene>(sceneOf(FLOW[index]));
    this.frames(120, () => scene.sys.isActive() && scene.step === index);
    this.frames(15);
    return scene;
  }

  startLevel(id: LevelId): Level {
    const level = this.start(stepOf(id)) as Level;
    level.god = false;
    return level;
  }

  /** Headless steps don't draw. */
  draw(): void {
    this.game.step(this.t, 0);
  }

  /** `index`: the story step to go on at (-1: the title) */
  release(index: number): void {
    Date.now = this.realDateNow;
    setSoundMuted(this.wasMuted, false);
    restartAt(this.game, index);
    ignoreOrientation(false);
    for (const [c, id] of this.wasAt) saveStepId(c, id);
    saveBeaten(this.wasBeaten);
    this.game.loop.resetDelta();
    if (this.wasRunning) this.game.loop.wake();
  }
}

let held: { stepper: Stepper; step: number } | null = null;

function heldStepper(game: Phaser.Game, step: number): Stepper {
  if (!held) held = { stepper: new Stepper(game), step };
  held.step = step;
  return held.stepper;
}

export async function holdCutscene(game: Phaser.Game, id: CutsceneId, stop: (beat: Beat) => boolean, extra = 0): Promise<string> {
  const step = stepOf(id);
  if (step < 0) return `no cutscene "${id}" in FLOW`;
  const s = heldStepper(game, step);
  const cs = s.start(step) as Cutscene;
  const beats = cs.script.beats;
  const settle = async () => { for (let k = 0; k < 12; k++) await null; };   // the script's promises run on
  let seen = -1, found = -1;
  for (let i = 0; i < 60 * 300; i++) {
    if (!cs.sys.isActive()) return 'the cutscene ended first';
    for (; seen < cs.beatIndex && found < 0; seen++) if (stop(beats[seen + 1])) found = seen + 1;   // beats that started, even instant ones
    if (found >= 0 && !cs.typing) {
      for (let k = 0; k < extra; k++) { s.frames(1); await settle(); }
      s.draw();
      return JSON.stringify(beats[found]);
    }
    cs.tap();
    cs.puzzle?.solve();
    s.frames(1);
    await settle();
  }
  return 'timed out';
}

export function holdLevel(game: Phaser.Game, id: LevelId, stop: (level: Level) => boolean, maxSecs = 60): string {
  const s = heldStepper(game, stepOf(id));
  const level = s.startLevel(id);
  level.controls.driver = autopilot(level);
  const n = s.frames(maxSecs * 60, () => stop(level));
  s.draw();
  return `${EN[level.def.name]} after ${(n / 60).toFixed(1)} s: ${level.phase}, ${progress(level)}`;
}

export const progress = (level: Level) => (level.chase ? `lead ${level.chase.lead.toFixed(0)} s` : level.def.goal ? `${level.collected}/${level.def.goal.count}` : `${level.dev.bosses()}/${level.def.bosses?.length ?? 0} bosses`);

export function release(): void {
  held?.stepper.release(held.step);
  held = null;
}

function stepped<T>(game: Phaser.Game, resumeAt: number, fn: (s: Stepper) => T): T {
  if (held) release();                                 // one stepper at a time (each one swaps Date.now)
  const s = new Stepper(game);
  try { return fn(s); } finally { s.release(resumeAt); }
}

const isAny = (e: Enemy, ...kinds: (abstract new (...args: never[]) => Enemy)[]): boolean => kinds.some(k => e instanceof k);

export function autopilot(level: Level): NonNullable<Controls['driver']> {
  let holdJumpUntil = 0, airJumpAt = Infinity, airJumpHold = 0, rescued = false;
  return (press, hold) => {
    const p = level.player, b = p.body, now = level.clock;
    if (p.dead || level.over) return;
    if (level.phase === 'ready') { press('jump'); return; }
    const front = b.right, feet = b.bottom, onGround = b.blocked.down && b.velocity.y >= 0;   // as the bird sees it (Player.step)
    const enemies = level.dev.enemies().filter(e => e.alive && !(e instanceof Feather && e.harmless));
    const { ground, pits, hazards, patches } = level.dev.layout();
    const overSlide = (e: Enemy) => !(e instanceof Lime && e.charging) && !isAny(e, Archid, Fae, Spark, Feather)
      && e.box.y + e.box.h < feet - BIRD_BOX.slideH && e.box.y + e.box.h > feet - BIRD_BOX.h;
    const jump = (ms: number) => { press('jump'); holdJumpUntil = now + ms; };
    // on a sled, things come sooner the faster it goes: what it sees ahead stretches with its speed
    const k = p.speed / PLAYER.runSpeed;

    if (onGround && p.dashCooldown(now) > 0 && enemies.some(e => e instanceof Lime && e.charging && e.box.x - front > 30 && e.box.x - front < 60)) { jump(400); airJumpAt = now + 260; airJumpHold = 400; }
    if (enemies.some(e => e instanceof Slash && e.lane === 'big' && e.box.x - front < 30 && e.box.x + e.box.w > b.x)) press(level.controls.rainbowCharged.has('attack') ? 'attack' : 'dash');
    if (enemies.some(e => e instanceof Lime && e.openToRainbow) && level.controls.rainbowCharged.has('attack')) press('attack');
    if (enemies.some(e => (e instanceof Wall || e instanceof Fae || e instanceof Spark || (e instanceof Lime && e.charging)) && e.x - front > 0 && e.x - front < 40)) press('dash');
    // a sled's full jump from as far as this comes down on a snowman's head and bounces off it; closer, it clears it
    if (onGround && enemies.some(e => e instanceof Snowman && !e.harmless && e.box.x - front > 0.12 * p.speed && e.box.x - front < 0.47 * p.speed)) jump(400);
    // a snowball rolls at it: the same, as far as it closes in meanwhile
    const closing = p.speed - ROLL_VX;
    if (onGround && enemies.some(e => e instanceof Snowball && e.box.x - front > 0.12 * closing && e.box.x - front < 0.44 * closing)) jump(400);
    if (onGround && patches.some(d => d.kind === 'drift' && d.x0 - front > 4 && d.x0 - front < 0.12 * p.speed)) jump(400);
    // coming down from a sled jump into a pit: the double jump (onto a snowman or a snowball it bounces)
    if (onGround) rescued = false;
    if (level.def.sled && !onGround && !rescued && b.velocity.y > 0) {
      const g = SLED_JUMP.gravity, vy = b.velocity.y, t = (Math.sqrt(vy * vy + 2 * g * Math.max(0, GROUND_Y - feet)) - vy) / g;
      const x0 = b.x + p.speed * t, x1 = x0 + b.width;
      if (!ground.some(s => s.x0 < x1 && s.x1 > x0) && t < 0.3) { jump(300); rescued = true; }
    }
    if (enemies.some(e => !overSlide(e) && !isAny(e, Wall, Needle, Fae, Shockwave, Slash, Lime, Snowman, Snowball) && e.x - front > -10 && e.x - front < 34
      && e.box.y + e.box.h > feet - 36 && e.box.y < feet - 4)) press('attack');
    if (onGround && enemies.some(e => e instanceof Slash && e.lane === 'low' && e.box.x - front > 18 && e.box.x - front < 40)) jump(60);
    if (onGround && enemies.some(e => e instanceof Needle && e.x - front > 60 && e.x - front < 110)) jump(300);
    const waves = enemies.filter(e => e instanceof Shockwave && e.dir < 0 && e.box.x + e.box.w > b.x);
    if (onGround && waves.some(e => e.box.x - front > 4 && e.box.x - front < 30)) {
      jump(270);
      if (waves.length > 1) { airJumpAt = now + 330; airJumpHold = 600; }
    }
    // wide pits get a second jump, not the dash (it stays free for the walls); under a low overhang no jump gets over: dashed
    for (const { x0: edge, x1: far } of pits) {
      if (hazards.some(h => h.x < far && h.x + h.w > edge)) { if (edge - front > -2 && edge - front < 6 && onGround) press('dash'); continue; }
      if (edge - front > 6 * k && edge - front < 20 * k && onGround) {
        jump(270);
        if (far - edge >= 80) { airJumpAt = now + 300; airJumpHold = 1500; }
      }
    }
    // a pit just ahead gets its own jump: one for an item over it would take off too soon; a ramp ahead gets there
    const pitAhead = pits.some(pit => pit.x0 - front > -4 && pit.x0 - front < 90 * k);
    const rampAhead = enemies.some(e => e instanceof Ramp && e.box.x + e.box.w - front > -4 && e.box.x - front < 110 * k);
    // where a sled's jump comes down: clear of snowmen, snowballs and pits
    const hopTo = p.speed * 0.6 + 24;
    const clear = !enemies.some(e => e instanceof Smashable && e.box.x + e.box.w - b.x > 0 && e.box.x - front < hopTo)
      && !pits.some(pit => pit.x0 - front < hopTo && pit.x1 - b.x > 0);
    if (onGround && now >= holdJumpUntil && !pitAhead && !rampAhead && (!level.def.sled || clear)) {
      for (const [img, kind] of level.dev.pickups()) {
        const dx = img.x - p.x, rise = feet - img.y;
        if (img.body || kind !== (level.def.goal?.item ?? level.def.chase?.item) || dx < 40 * k || dx > 60 * k || rise < 26) continue;
        jump(rise > 50 ? 400 : 40 + rise * 3);
        if (rise > 62) { airJumpAt = now + 320; airJumpHold = 300; }
        break;
      }
    }
    if (now >= airJumpAt) { jump(airJumpHold); airJumpAt = Infinity; }
    // a sled's glide floats low into what comes rolling: held only on the way up
    if (now < holdJumpUntil && (!level.def.sled || b.velocity.y < 0)) hold('jump');
    if (enemies.some(e => overSlide(e) && e.x - p.x < 70 && e.x - p.x > -30)
      || hazards.some(h => h.x - front < 30 && h.x + h.w > b.x - 4 && h.y + h.h > feet - BIRD_BOX.h)) hold('slide');
  };
}

/** hits and falls from now on */
function countSetbacks(level: Level): () => number {
  let n = 0;
  until(level, level.events, [[LevelEvent.Setback, () => n++]]);
  return () => n;
}

function playLevel(s: Stepper, id: LevelId, maxSecs: number): LevelRun {
  const level = s.startLevel(id);
  const lost: string[] = [];
  const cause = () => {
    const p = level.player, box = p.box;
    const hit = level.dev.enemies().find(e => e.alive && !e.harmless && overlaps(e.box, box));
    return p.dead ? 'pit' : hit ? hit.constructor.name.toLowerCase() : level.dev.layout().hazards.some(h => overlaps(h, box)) ? 'branch' : '?';
  };
  until(level, level.events, [[LevelEvent.Setback, () => lost.push(cause())]]);
  level.controls.driver = autopilot(level);
  s.frames(maxSecs * 60, () => level.over);
  const { lives, name } = level.def;
  const ok = level.phase === 'cleared';
  const how = ok ? `cleared in ${level.elapsed.toFixed(0)} s` : level.phase === 'failed' ? `failed after ${level.elapsed.toFixed(0)} s` : `not done after ${maxSecs} s`;
  const hearts = lives || level.def.chase ? `, ${lives ? 'hearts lost' : 'setbacks'} ${lost.length}${lost.length ? ` (${lost.join(', ')})` : ''}` : '';
  return { id, ok, line: `${id} ${EN[name]}: ${how}, ${progress(level)}${hearts}` };
}

const LEVEL_SECS = 180, BOSS_SECS = 300;

export function playLevels(game: Phaser.Game, resumeAt: number, ids = Object.keys(LEVELS) as LevelId[]): LevelRun[] {
  return stepped(game, resumeAt, s => ids.map(id => {
    const secs = LEVELS[id].bosses ? BOSS_SECS : LEVEL_SECS;
    try { return playLevel(s, id, secs); } catch (e) { return { id, ok: false, line: `${id}: ${String(e)}` }; }
  }));
}

function sendKey(scene: Phaser.Scene, name: KeyName, type: 'keydown' | 'keyup' = 'keydown'): void {
  scene.input.keyboard!.emit(`${type}-${name}`, new KeyboardEvent(type));
}

/** Sings every note on time, holds the long ones, and pets the cat when its ring is right. */
function sing(s: Stepper, song: Song, until: () => boolean, maxFrames: number): void {
  const held: Partial<Record<Lane, Note>> = {};
  s.frames(maxFrames, () => {
    if (until()) return true;
    if (song.phase === 'petting') { if (song.dev.near()) sendKey(song, 'SPACE'); return false; }
    for (const lane of [0, 1] as const) {
      const name = lane ? 'RIGHT' : 'LEFT', h = held[lane];
      if (h) { if (!h.holding) { sendKey(song, name, 'keyup'); delete held[lane]; } continue; }
      const n = song.notes.find(n => n.lane === lane && !n.result);
      if (!n || song.now < n.t - 0.01) continue;
      sendKey(song, name);
      if (n.holding) held[lane] = n; else sendKey(song, name, 'keyup');
    }
    return false;
  });
}

export function runChecks(game: Phaser.Game, resumeAt: number): Check[] {
  return stepped(game, resumeAt, s => {
    const checks: Check[] = [];
    const check = (name: string, fn: () => [boolean, string]) => {
      const wasBeaten = savedBeaten();
      try { const [ok, detail] = fn(); checks.push({ name, ok, detail }); } catch (e) { checks.push({ name, ok: false, detail: String(e) }); } finally { saveBeaten(wasBeaten); }
    };
    const tap = (level: Level, id: 'jump' | 'dash' = 'jump') => {
      let done = false;
      level.controls.driver = press => { if (!done) { press(id); done = true; } };
      s.frames(1);
      level.controls.driver = undefined;
    };

    check('the first press starts the run, without a jump', () => {
      const l = s.startLevel('l2');
      tap(l);
      s.frames(10);
      return [l.phase === 'running' && l.player.body.blocked.down, `${l.phase}, on the ground: ${l.player.body.blocked.down}`];
    });
    check('a sled, cleared: it rides on by itself, past what comes, with one jump for each pit', () => {
      const l = s.startLevel('chase'), p = l.player;
      tap(l); s.frames(30);
      l.dev.clear();
      const x0 = p.x, pits = new Set<number>();
      let jumps = 0, again = 0, boosts = 0, lowest = 0;
      p.on(PlayerEvent.Jump, (air: boolean) => { if (air) again++; else jumps++; });
      p.on(PlayerEvent.Boost, () => boosts++);
      const n = s.frames(60 * 120, () => {
        const x = p.body.x;
        for (const pit of l.dev.layout().pits) if (x > pit.x0 && x < pit.x1) pits.add(pit.x0);
        lowest = Math.max(lowest, p.body.bottom);
        return pits.size === 3 && p.onGround;
      });
      const ok = l.phase === 'cleared' && pits.size === 3 && jumps === 3 && !again && !boosts && lowest <= GROUND_Y + 1;
      return [ok, `${pits.size} pits, ${jumps} jumps and ${again} in the air, ${boosts} boosts, feet ${Math.round(lowest - GROUND_Y)} px under the ground at most, rode ${Math.round(p.x - x0)} px in ${(n / 60).toFixed(1)} s`];
    });
    check('a sled: coming down on a snowman bounces off its head, faster; coming down into its side crashes', () => {
      const l = s.startLevel('chase'), p = l.player, sled = l.def.sled!;
      for (const e of l.dev.enemies()) e.gone = true;
      // baubles out of reach, also the ones placed later: they boost too
      const away = () => { for (const [img] of l.dev.pickups()) if (img.y > -1000) { l.tweens.killTweensOf(img); img.y = -1000; } };
      const framesAway = (n: number, until = () => false) => s.frames(n, () => { away(); return until(); });
      tap(l); framesAway(60);
      // a full jump from `ahead` (times the speed) off: from this far it comes down on its head (as the bot jumps), from further into its side
      const jumpAt = (ahead: number) => {
        l.dev.spawn('s', p.x + 14 + ahead * p.speed);
        let held = 0;
        l.controls.driver = (press, hold) => { if (held++ === 0) press('jump'); else if (held < 25) hold('jump'); };
        framesAway(2);
        const before = p.speed, setbacks = countSetbacks(l);
        framesAway(60, () => p.boosts > 0 || setbacks() > 0);
        l.controls.driver = undefined;
        const boinked = p.boosts > 0, faster = p.speed - before, crashed = setbacks() > 0;
        framesAway(90, () => p.onGround && !l.dev.enemies().some(e => e.alive && Math.abs(e.x - p.x) < 40));
        return { boinked, faster, crashed };
      };
      const head = jumpAt(0.45);
      framesAway(60);
      const side = jumpAt(0.6);
      return [head.boinked && head.faster >= sled.boink - 1 && !head.crashed && side.crashed && !side.boinked,
        `on its head: boinked ${head.boinked}, ${head.faster.toFixed(0)} px/s faster, crashed ${head.crashed}; into its side: crashed ${side.crashed}, boinked ${side.boinked}`];
    });
    check('a crash into a snowman or a snowball: its hop brings no boink off the same one', () => {
      // px before it and under its top, coming down: from here the crash's hop ends on its head
      const runs = (['s', 'S'] as const).map(kind => {
        const l = s.startLevel('chase'), p = l.player;
        tap(l); s.frames(30);
        for (const e of l.dev.enemies()) e.gone = true;
        s.frames(1);
        l.dev.spawn(kind, p.x + 60);
        const { x, y } = l.dev.enemies().at(-1)!.box, setbacks = countSetbacks(l);
        p.body.reset(x - 6, y + 12);
        p.setVelocityY(200);
        let highest = Infinity, boinks = 0;
        p.on(PlayerEvent.Boost, () => boinks++);
        s.frames(60, () => { if (setbacks()) highest = Math.min(highest, p.body.bottom); return false; });
        return { kind, crashed: setbacks() > 0, over: highest <= y + BOINK.deep, boinks };
      });
      return [runs.every(r => r.crashed && r.over && !r.boinks), runs.map(r => `${r.kind}: crashed ${r.crashed}, hopped back to its top ${r.over}, boinks ${r.boinks}`).join('; ')];
    });
    check('Flo hides in one snowman from half the lead on: a line each for riding past him, into him and bouncing off him, with a burst', () => {
      const runs = (['chase.forgot', 'chase.crashed', 'chase.trampoline'] as const).map(line => {
        const l = s.startLevel('chase'), p = l.player, said: string[] = [], hiding = new Set<Enemy>();
        const hear = (e: SayEvent) => said.push(e.text);
        l.events.on(LevelEvent.Say, hear);
        const find = () => { for (const e of l.dev.enemies()) if (e instanceof FloSnowman) hiding.add(e); return hiding.size > 0; };
        l.controls.driver = autopilot(l);
        s.frames(60 * 5, find);
        const early = hiding.size;
        const halfway = () => { l.chase!.lead = l.def.chase!.lead / 2 - 1; };
        halfway();
        s.frames(60 * 20, find);
        l.controls.driver = undefined;
        // from the ground up: this far ahead, the slope has its box lower
        const flo = [...hiding][0], { x, w, h } = flo.box, above = GROUND_Y - h - 10;
        for (const e of l.dev.enemies()) if (e !== flo) e.gone = true;
        // a burst long over: bursting, it would bounce off him instead of crashing
        p.burst(0); p.speed = l.def.sled!.cruise;
        if (line === 'chase.trampoline') { p.body.reset(x + w / 2 - 10, above); p.setVelocityY(200); } else p.body.reset(line === 'chase.crashed' ? x - 30 : x + w + 20, GROUND_Y);
        s.frames(20);
        const bursts = p.burstLeft(l.clock) > 0.8;
        halfway();
        l.controls.driver = autopilot(l);
        s.frames(60 * 10, () => { find(); return false; });
        l.events.off(LevelEvent.Say, hear);
        return { line, early, hiding: hiding.size, said: said.join(' '), bursts };
      });
      const ok = runs.every(r => !r.early && r.hiding === 1 && r.said === r.line) && runs[2].bursts;
      return [ok, runs.map(r => `${r.hiding} of him (${r.early} before half), said ${r.said}`).join('; ') + `, burst ${runs[2].bursts}`];
    });
    check('pause only while running, resume goes on', () => {
      const l = s.startLevel('l2');
      l.pauseRun(); s.frames(1);
      const ready = l.scene.isPaused();
      tap(l); l.pauseRun(); s.frames(1);
      const running = l.scene.isPaused();
      l.resumeRun(); s.frames(12);
      return [!ready && running && !l.scene.isPaused() && l.phase === 'running', `paused when ready: ${ready}, when running: ${running}, after resume: ${l.scene.isPaused()}`];
    });
    check('a hit blinks: no second hit right after', () => {
      const l = s.startLevel('l2');
      tap(l); l.hurt(); l.hurt(); s.frames(30); l.hurt();
      return [l.lives === 2, `hearts ${l.lives}/3 after three hits within half a second`];
    });
    check('the dash can\'t be hurt', () => {
      const l = s.startLevel('l5');
      tap(l); s.frames(20); tap(l, 'dash'); l.hurt();
      return [l.lives === 3 && l.player.dashing(l.clock), `hearts ${l.lives}/3, dashing: ${l.player.dashing(l.clock)}`];
    });
    check('out of hearts: failed, a press restarts (not too soon)', () => {
      const l = s.startLevel('l2');
      tap(l); l.lives = 1; l.hurt();
      const failed = l.phase;
      tap(l);
      const soon = l.phase;
      s.frames(60); tap(l); s.frames(5);
      return [failed === 'failed' && soon === 'failed' && l.phase === 'ready' && l.lives === 3 && l.elapsed === 0,
        `${failed}, press at once: ${soon}, press later: ${l.phase} with ${l.lives} hearts`];
    });
    check('a fall costs a heart; back on solid ground past the pit, waiting', () => {
      const l = s.startLevel('l3');
      l.god = true;
      tap(l);
      let fellAt = -1;
      s.frames(60 * 60, () => {
        if (l.player.dead && fellAt < 0) { fellAt = l.player.x; l.god = false; }
        return fellAt >= 0 && l.phase === 'ready';
      });
      const { ground } = l.dev.layout();
      const safe = ground.some(g => l.player.x > g.x0 && l.player.x < g.x1) && l.player.x > fellAt;
      return [fellAt >= 0 && l.phase === 'ready' && safe && l.lives === 2,
        fellAt < 0 ? 'never fell in a minute' : `fell at x ${Math.round(fellAt)}, back at ${Math.round(l.player.x)}: ${l.phase}, hearts ${l.lives}/3`];
    });
    check('cleared: runs on, a press continues the story', () => {
      const l = s.startLevel('l2');
      tap(l); l.dev.clear(); s.frames(10);
      const running = l.birdRuns;
      s.frames(60); tap(l); s.frames(60);
      const c = game.scene.getScene(SCENES.Cutscene) as Cutscene;
      return [running && c.sys.isActive() && c.step === l.step + 1, `running after the clear: ${running}, then: ${c.sys.isActive() ? `cutscene step ${c.step}` : 'no cutscene'}`];
    });
    check('the song: every note sung clears it, the petting after the sneeze too; upright only while it plays', () => {
      const song = s.start(stepOf('home')) as Song;
      const upright = game.scale.height > game.scale.width;
      sendKey(song, 'SPACE');
      sing(s, song, () => song.phase === 'cleared' || song.phase === 'failed', 60 * 90);
      const sung = song.notes.filter(n => n.result === 'hit').length, phase = song.phase, down = song.dev.floDown();
      s.frames(60); sendKey(song, 'SPACE');
      const c = game.scene.getScene(SCENES.Cutscene) as Cutscene;
      s.frames(60 * 2, () => c.sys.isActive());
      const back = game.scale.width > game.scale.height;
      return [upright && phase === 'cleared' && sung === song.notes.length && down && c.sys.isActive() && back,
        `upright: ${upright}, ${phase} with ${sung}/${song.notes.length} notes sung, Flo back down: ${down}, then ${c.sys.isActive() ? 'the cutscene' : 'no cutscene'}, landscape again: ${back}`];
    });
    check('the song: nothing sung wakes the cat; a press later starts it over, still upright', () => {
      const song = s.start(stepOf('home')) as Song;
      sendKey(song, 'SPACE');
      s.frames(60 * 30, () => song.phase === 'failed');
      const failed = song.phase, at = song.now;
      s.frames(60); sendKey(song, 'SPACE'); s.frames(5);
      const upright = game.scale.height > game.scale.width;
      return [failed === 'failed' && song.phase === 'ready' && song.notes.every(n => !n.result) && upright,
        `${failed} at ${at.toFixed(1)} s, then ${song.phase} with ${song.notes.filter(n => n.result).length} notes judged, upright: ${upright}`];
    });
    check('the song: pause only while it plays; its clock stands still, a press goes on', () => {
      const song = s.start(stepOf('home')) as Song;
      song.pause(); s.frames(1);
      const ready = song.paused;
      sendKey(song, 'SPACE'); s.frames(60 * 3);
      sendKey(song, 'ESC'); s.frames(30);
      const at = song.now, paused = song.paused;
      s.frames(60);
      const stood = song.now === at;
      sendKey(song, 'SPACE'); s.frames(30);
      return [!ready && paused && stood && !song.paused && song.now > at,
        `paused when ready: ${ready}, while singing: ${paused}, its clock ${stood ? 'stood' : 'ran'}, then ${song.paused ? 'still paused' : `on at ${song.now.toFixed(2)} s`}`];
    });
    check('the footprint puzzle: brushing uncovers the tracks; a pick gets its remark, only the cat\'s ends it', () => {
      const cs = s.start(stepOf('christmas-arrival')) as Cutscene;
      const said: TrackKind[] = [];
      let solved = false;
      const p = new TracksPuzzle(cs, 95, (kind, then) => { said.push(kind); then(); }, () => { solved = true; });
      const pointer = (type: string, x: number, y: number, isDown: boolean) => cs.input.emit(type, { x, y, isDown }, []);
      const rowY = (kind: TrackKind) => p.top + PUZZLE.rows[p.rows.indexOf(kind)];
      const tapAt = (y: number) => { pointer('pointerdown', p.left + 100, y, true); pointer('pointerup', p.left + 100, y, false); };
      tapAt(rowY('cat'));
      const early = said.length;
      for (const y of PUZZLE.rows.flatMap(r => [r - 6, r, r + 6]).map(r => p.top + r)) {
        pointer('pointerdown', p.left, y, true);
        for (let x = p.left; x < p.left + PUZZLE.w; x += 5) pointer('pointermove', x, y, true);
        pointer('pointerup', p.left + PUZZLE.w, y, false);
      }
      const wrong = p.rows.filter(k => k !== 'cat');
      for (const k of wrong) tapAt(rowY(k));
      const before = solved;
      tapAt(rowY('cat'));
      return [early === 0 && p.found.size === 3 && !before && solved && said.join() === [...wrong, 'cat'].join(), `${early} said before brushing, found ${[...p.found].join(' ')}, said ${said.join(' ')}, solved ${before} -> ${solved}`];
    });
    check('every chapter: its first step -> every step -> the title', () => {
      const runs: string[] = [];
      let ok = true;
      for (const c of CHAPTER_IDS.filter(c => chapterSteps(c).length)) {
        const first = firstStep(c), last = first + chapterSteps(c).length - 1, seen: number[] = [];
        let scene = s.start(first);
        for (let guard = 0; guard < FLOW.length + 2; guard++) {
          const step = scene.step;
          seen.push(step);
          const kind = FLOW[step].kind;
          if (kind === 'credits') s.frames(60 * 60, () => (scene as Credits).dev.skips());
          if (kind === 'level') { const l = scene as Level; tap(l); l.dev.clear(); s.frames(60); tap(l); }
          else if (kind === 'song') { const e = scene as Song; e.dev.clear(); s.frames(60); sendKey(e, 'ENTER'); }
          else if (kind === 'cutscene' && (scene as Cutscene).script.unskippable) (scene as Cutscene).end();
          else sendKey(scene, 'ESC');
          const next = step < last ? sceneOf(FLOW[step + 1]) : SCENES.Title;
          const target = game.scene.getScene<FlowScene>(next);
          s.frames(60 * 5, () => target.sys.isActive() && (next === SCENES.Title || target.step === step + 1));
          if (next === SCENES.Title) break;
          scene = target;
          s.frames(30);
        }
        const all = seen.length === last - first + 1 && seen.every((v, i) => v === first + i);
        const title = game.scene.isActive(SCENES.Title);
        ok &&= all && title;
        runs.push(`${c}: steps ${seen.join(' ')} of ${first}-${last}, then ${title ? 'the title' : 'no title'}`);
      }
      return [ok, runs.join('; ')];
    });
    check('the title: L asks the language and comes back (Esc or a pick), a press starts the story; the credits, once played through, go back', () => {
      saveStepId('birthday', undefined);
      s.frames(1);
      restartAt(game, -1);
      const title = game.scene.getScene(SCENES.Title), lang = game.scene.getScene(SCENES.Language), credits = game.scene.getScene(SCENES.Credits);
      s.frames(30, () => title.sys.isActive());
      const toLanguageAndBack = (key: KeyName) => {
        sendKey(title, 'L');
        const asked = s.frames(60, () => lang.sys.isActive()) < 60;
        s.frames(15);
        sendKey(lang, key);
        const back = s.frames(60, () => title.sys.isActive()) < 60;
        s.frames(15);
        return asked && back;
      };
      const escaped = toLanguageAndBack('ESC'), picked = toLanguageAndBack('ENTER');
      sendKey(title, 'ENTER');
      const intro = game.scene.getScene(SCENES.Cutscene) as Cutscene;
      const started = s.frames(60, () => intro.sys.isActive() && intro.step === firstStep('birthday')) < 60;
      const creditsOn = (beaten: boolean) => {
        saveBeaten(beaten);
        restartAt(game, -1);
        s.frames(30, () => title.sys.isActive());
        sendKey(title, 'C');
        return s.frames(60, () => credits.sys.isActive()) < 60;
      };
      const hidden = !creditsOn(false);
      const rolled = creditsOn(true);
      s.frames(30);
      sendKey(credits, 'ESC');
      const back = s.frames(60, () => title.sys.isActive() && !credits.sys.isActive()) < 60;
      return [escaped && picked && started && hidden && rolled && back,
        `the language and back, by Esc: ${escaped}, by a pick: ${picked}; story started (${language()}): ${started}, credits hidden before: ${hidden}, then: ${rolled}, back to the title: ${back}`];
    });
    check('the credits: a tap goes on rolling, holding rolls 4x as fast (not on the skip button), skip once the whole cast is on screen', () => {
      const c = s.start(FLOW.findIndex(e => e.kind === 'credits')) as Credits;
      const pointer = (down: boolean, over: object[] = []) => c.input.emit(down ? 'pointerdown' : 'pointerup', { id: 7 }, over);
      const rolled = (frames: number) => { const y = c.dev.rollY(); s.frames(frames); return y - c.dev.rollY(); };
      const skipsAtFirst = c.dev.skips();
      pointer(true); s.frames(1); pointer(false); s.frames(30);
      const afterTap = c.sys.isActive();
      const slow = rolled(60);
      pointer(true);
      const fast = rolled(60);
      let early = false;
      s.frames(60 * 60, () => { if (c.dev.skips() && !c.dev.castShown()) early = true; return c.dev.skips(); });
      pointer(false);
      const skips = c.dev.skips() && !early;
      pointer(true, [c]);
      const onButton = rolled(60);
      pointer(false, [c]);
      sendKey(c, 'ESC');
      const back = s.frames(60, () => game.scene.isActive(SCENES.Title)) < 60;
      return [!skipsAtFirst && afterTap && Math.abs(fast / slow - 4) < 0.2 && Math.abs(onButton - slow) < 1 && skips && back,
        `skip at first: ${skipsAtFirst}, rolling after a tap: ${afterTap}, a second: ${slow.toFixed(0)} px, held: ${fast.toFixed(0)} px, held on the button: ${onButton.toFixed(0)} px; skip once the cast is on screen: ${skips}, Esc to the title: ${back}`];
    });
    check('a reload: the title goes on where the story was; a new game starts over and forgets it, and so does its end', () => {
      const title = game.scene.getScene(SCENES.Title);
      const toTitle = () => { s.frames(1); restartAt(game, -1); s.frames(30, () => title.sys.isActive()); s.frames(15); };
      const at = stepOf('l2');
      s.start(at);
      const kept = continueAt('birthday');
      toTitle();
      sendKey(title, 'ENTER');
      const level = game.scene.getScene(SCENES.Level) as Level;
      const on = s.frames(60, () => level.sys.isActive() && level.step === at) < 60;
      toTitle();
      sendKey(title, 'N');
      const intro = game.scene.getScene(SCENES.Cutscene) as Cutscene;
      const anew = s.frames(60, () => intro.sys.isActive() && intro.step === firstStep('birthday')) < 60 && continueAt('birthday') < 0;
      s.start(at);
      s.start(FLOW.findIndex(e => e.kind === 'credits'));
      const ended = continueAt('birthday');
      return [kept === at && on && anew && ended < 0,
        `kept: step ${kept} (of ${at}), the title goes on there: ${on}; a new game starts over and forgets it: ${anew}, and so does the end: ${ended < 0}`];
    });
    check('an old save (one place, from before chapters) goes on in the birthday story', () => {
      const was = localStorage.getItem(SAVE_KEY);
      localStorage.setItem(SAVE_KEY, JSON.stringify({ muted: false, volume: 0.5, beaten: false, place: 'l3' }));
      const at = continueAt('birthday');
      saveBeaten(false);
      const rewritten = (JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') as { place?: string; places?: Record<string, string> });
      if (was === null) localStorage.removeItem(SAVE_KEY);
      else localStorage.setItem(SAVE_KEY, was);
      return [at === stepOf('l3') && rewritten.place === undefined && rewritten.places?.birthday === 'l3',
        `goes on at step ${at} (l3 is ${stepOf('l3')}), saved again as ${JSON.stringify(rewritten)}`];
    });
    check('20 restarts: no listeners, textures or sounds pile up', () => {
      const l = s.startLevel('l3');
      const count = () => {
        const hud = game.scene.getScene(SCENES.HUD);
        const listeners = (e: Phaser.Events.EventEmitter) => e.eventNames().reduce((n, k) => n + e.listenerCount(k), 0);
        return {
          game: listeners(game.events), level: listeners(l.events), keys: listeners(l.input.keyboard!) + listeners(hud.input.keyboard!),
          input: listeners(l.input) + listeners(hud.input), textures: game.textures.getTextureKeys().length, sounds: game.sound.getAllPlaying().length,
        };
      };
      const restart = () => { l.restartStage(); s.frames(20); tap(l); s.frames(10); };
      restart();
      const first = count();
      for (let i = 0; i < 19; i++) restart();
      const last = count();
      const grew = (Object.keys(first) as (keyof typeof first)[]).filter(k => last[k] > first[k]);
      return [grew.length === 0, grew.length ? grew.map(k => `${k} ${first[k]} -> ${last[k]}`).join(', ') : Object.entries(last).map(([k, v]) => `${k} ${v}`).join(', ')];
    });
    return checks;
  });
}
