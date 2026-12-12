import Phaser from 'phaser';
import { DASH, GAME_W, GAME_H, RETRY_DELAY, WIDE, type ButtonId } from '../constants';
import type Level from './Level';
import { LevelEvent, until, type BannerEvent, type ClearEvent, type LevelHook, type LivesEvent, type PickupEvent, type SayEvent } from '../events';
import { SpeechBubble } from '../ui/SpeechBubble';
import { CHARACTERS, RUN_LINES, speaker } from '../story/characters';
import type { BossState } from '../entities/BossFight';
import { PlayerEvent } from '../entities/Player';
import { ITEMS, textureOf } from '../items';
import { label, type Label } from '../ui/text';
import { LINE_H, textWidth, wrapText } from '../ui/font';
import { UI } from '../ui/colors';
import { itemBanner } from '../ui/itemBanner';
import { PauseMenu, freezeTime, pauseButton } from '../ui/PauseMenu';
import { drawDashBar, tintDashLabel } from '../ui/dashBar';
import { tex } from '../assets/keys';
import { SCENES } from './keys';
import { isSoundMuted } from '../audio/settings';
import { onPress, pressTo, swingOf, type Verbs } from '../controls';
import { t } from '../language';

const fmt = (s: number) => s.toFixed(2);
const CX = GAME_W / 2, CY = GAME_H / 2;
const BANNER_Y = CY - 16;
/** px the start screen's lines keep from the sides */
const HELP_MARGIN = 8;
const SLOT_PITCH = 19;
const EMPTY_SLOT_ALPHA = 0.3;
/** the chase's meter, under the level's name */
const CHASE = { w: 100, y: 20 };
/** `kmh`: for each px/s; at its top speed the number flashes every `flashMs`, and for `boostMs` after a boost; `flowY`: the flow meter */
const SPEEDO = { kmh: 0.2, segments: 12, w: 4, gap: 1, y: 20, flashMs: 120, boostMs: 360, flowY: 25 };
/** over the banner and the speech bubble */
const PAUSE_DEPTH = 110;
type MoveBar = { label: Label; bar: Phaser.GameObjects.Graphics; x: number };
type Move = { verb: 'jump' | keyof Verbs; name: string; key: string };

export default class HUD extends Phaser.Scene {
  private level!: Level;
  private timer!: Label;
  private pauseBtn!: Phaser.GameObjects.Image;
  private goal?: { count: Label; icon: Phaser.GameObjects.Image } | { slots: Phaser.GameObjects.Image[] };
  private hearts: Phaser.GameObjects.Image[] = [];
  private muteIcon!: Phaser.GameObjects.Image;
  private bossBar?: Phaser.GameObjects.Graphics;
  private bossLabel?: Label;
  private chaseBar?: Phaser.GameObjects.Graphics;
  private speedo?: { bar: Phaser.GameObjects.Graphics; kmh: Label; shown: number; boostUntil: number };
  private dash?: MoveBar;
  private cleave?: MoveBar;
  private prompt!: Label;
  private help: Label[] = [];
  private pause!: PauseMenu;

  private bubble!: SpeechBubble;
  private saying?: Phaser.Time.TimerEvent;

  constructor() { super(SCENES.HUD); }

  init({ level }: { level: Level }): void {
    this.level = level;
  }

  create(): void {
    // laid out at the game's size: on a wide level's bigger canvas, drawn bigger
    if (this.level.def.wide) this.cameras.main.setZoom(WIDE.canvas).setOrigin(0, 0);
    // Phaser doesn't unpause the clock when the scene starts again
    freezeTime(this, false);
    this.bossBar = this.bossLabel = this.cleave = this.saying = undefined; // this scene object is reused: last run's objects are gone
    this.bubble = new SpeechBubble(this);
    this.topBar();
    this.startPrompt();
    const level = this.level;
    this.pause = new PauseMenu(this, {
      w: GAME_W, h: GAME_H, depth: PAUSE_DEPTH, button: this.pauseBtn, resume: () => level.resumeRun(), toTitle: () => level.quitToTitle(),
      keys: this.moves().map((m): [string, string] => [m.name, m.key]),
      onMute: () => this.muteIcon.setVisible(isSoundMuted()),
    });
    this.bindKeys();
    this.listen();
  }

  override update(): void {
    const level = this.level;
    if (!level.over) this.timer.setText(fmt(level.elapsed));
    if (level.chase) this.drawChase(level.chase.far);
    const now = level.time.now;
    if (this.speedo) this.drawSpeed(level.birdRuns ? level.player.speed : 0, now);
    if (this.dash) {
      const charged = level.controls.rainbowCharged.has('dash');
      this.drawBar(this.dash, charged ? 0 : level.player.dashCooldown(level.clock), charged, now);
    }
    if (level.rainbow.given) {
      this.cleave ??= this.moveBar(41, t('move.cleave'));
      this.drawBar(this.cleave, level.rainbow.cooldown('attack'), level.controls.rainbowCharged.has('attack'), now);
    }
  }

  private moveBar(y: number, text: string): MoveBar {
    return { label: label(this, 6, y, text, { color: UI.gold }), bar: this.add.graphics(), x: 6 + textWidth(text) + 6 };
  }

  /** `cool`: 1 to 0 */
  private drawBar(b: MoveBar, cool: number, charged: boolean, now: number): void {
    b.label.setAlpha(cool > 0 ? 0.4 : 1);
    tintDashLabel(b.label, charged, now);
    drawDashBar(b.bar.clear(), b.x, b.label.y + 2, cool, charged, now);
  }

  private topBar(): void {
    const { def } = this.level;
    this.pauseBtn = pauseButton(this, () => this.level.pauseRun());
    this.timer = label(this, 22, 7, fmt(0));
    this.hearts = Array.from({ length: def.lives ?? 0 }, (_, i) => this.add.image(10 + i * 12, 23, tex('ui.heart')));
    this.muteIcon = this.add.image(10 + this.hearts.length * 12 + (this.hearts.length ? 2 : 0), 23, tex('ui.mute')).setAlpha(0.8).setVisible(isSoundMuted());
    this.dash = def.verbs.dash ? this.moveBar(31, t('hud.dash')) : undefined;

    label(this, CX, 7, t(def.name), { origin: [0.5, 0], color: UI.dim });
    this.chaseBar = def.chase && this.add.graphics();
    this.speedo = def.sled && { bar: this.add.graphics(), kmh: label(this, GAME_W - 6, 7, '', { color: UI.gold, origin: [1, 0] }), shown: -1, boostUntil: 0 };

    this.goal = undefined;
    if (!def.goal) return;
    const pieces = ITEMS[def.goal.item].texture;
    if (typeof pieces === 'string') {
      this.goal = { count: label(this, GAME_W - 6, 7, `0/${def.goal.count}`, { color: UI.gold, origin: [1, 0] }), icon: this.add.image(0, 10, pieces) };
      this.placeIcon();
    } else {
      this.goal = {
        slots: pieces.map((key, i) => this.add.image(GAME_W - 14 - (pieces.length - 1 - i) * SLOT_PITCH, 11, key).setAlpha(EMPTY_SLOT_ALPHA)),
      };
    }
  }

  private say(e: SayEvent): void {
    this.saying?.remove();
    void this.bubble.say(speaker(RUN_LINES[e.text], this.level.def.portraits), t(e.text), e.at);
    this.saying = this.time.delayedCall(e.ms, () => this.bubble.hide());
  }

  private banner(e: BannerEvent): void {
    itemBanner(this, CX, BANNER_Y, e, 60);
  }

  private showBoss(s: BossState | null): void {
    this.bossBar ??= this.add.graphics();
    this.bossLabel ??= label(this, CX, 18, '', { origin: [0.5, 0], color: UI.gold });
    this.bossBar.clear();
    this.bossLabel.setVisible(!!s);
    if (!s) return;
    this.bossLabel.setText(t('hud.boss', { n: s.index + 1, of: s.count }));
    const pipW = 8, gap = 2, w = s.max * (pipW + gap) - gap, x0 = Math.round(CX - w / 2);
    for (let i = 0; i < s.max; i++) {
      this.bossBar.fillStyle(UI.panel).fillRect(x0 + i * (pipW + gap) - 1, 28, pipW + 2, 5);
      this.bossBar.fillStyle(i < s.hp ? UI.hp : UI.trough).fillRect(x0 + i * (pipW + gap), 29, pipW, 3);
    }
  }

  /** Bobo's mark closes in on the cat's: `far` 0 caught up, 1 gone */
  private drawChase(far: number): void {
    const x0 = Math.round(CX - CHASE.w / 2), catX = x0 + CHASE.w, boboX = Math.round(catX - Math.min(1, far) * CHASE.w), y = CHASE.y;
    const g = this.chaseBar!.clear();
    g.fillStyle(UI.panel, 0.8).fillRect(x0 - 3, y - 2, CHASE.w + 6, 6);
    g.fillStyle(UI.trough).fillRect(x0, y, CHASE.w, 2);
    g.fillStyle(far > 0.75 ? UI.hp : UI.gold).fillRect(boboX, y, catX - boboX, 2);
    g.fillStyle(CHARACTERS.bird.color).fillRect(boboX - 1, y - 1, 3, 4);
    g.fillStyle(CHARACTERS.cat.color).fillRect(catX - 1, y - 1, 3, 4);
  }

  private drawSpeed(speed: number, now: number): void {
    const s = this.level.def.sled!, o = this.speedo!, { segments: n, w, gap, y } = SPEEDO;
    const kmh = Math.round(speed * SPEEDO.kmh);
    if (kmh !== o.shown) { o.kmh.setText(t('hud.speed', { n: kmh })); o.shown = kmh; }
    o.kmh.setTint((speed >= s.max || now < o.boostUntil) && Math.floor(now / SPEEDO.flashMs) % 2 ? UI.text : UI.gold);
    const width = n * (w + gap) - gap, x0 = GAME_W - 6 - width, part = (v: number) => (n * (v - s.start)) / (s.max - s.start);
    const lit = speed ? Math.max(1, Math.round(part(speed))) : 0, cruise = Math.round(part(s.cruise));
    const g = o.bar.clear().fillStyle(UI.panel, 0.8).fillRect(x0 - 3, y - 2, width + 6, SPEEDO.flowY - y + 6);
    for (let i = 0; i < n; i++) g.fillStyle(i >= lit ? UI.trough : i >= cruise ? UI.hp : UI.gold).fillRect(x0 + i * (w + gap), y, w, 2);
    const level = this.level, flash = level.player.bursting(level.clock) && Math.floor(now / SPEEDO.flashMs) % 2;
    g.fillStyle(UI.trough).fillRect(x0, SPEEDO.flowY, width, 2);
    g.fillStyle(flash ? UI.text : UI.flow).fillRect(x0, SPEEDO.flowY, Math.round(width * level.flow), 2);
  }

  private showLives({ lives }: LivesEvent): void {
    this.hearts.forEach((h, i) => {
      const full = i < lives;
      if (h.texture.key === tex('ui.heart') && !full) {
        this.tweens.add({ targets: h, scale: 1.6, duration: 90, yoyo: true, onComplete: () => h.setScale(1) });
      }
      h.setTexture(full ? tex('ui.heart') : tex('ui.heart_empty'));
    });
  }

  private placeIcon(): void {
    if (this.goal && 'icon' in this.goal) this.goal.icon.setX(this.goal.count.left - 9);
  }

  private moves(): Move[] {
    const { verbs } = this.level.def, swing = swingOf(verbs), key = (id: ButtonId) => this.level.controls.label(id);
    const moves: Move[] = [{ verb: 'jump', name: t('move.jump'), key: key('jump') }];
    if (verbs.slide) moves.push({ verb: 'slide', name: t('move.slide'), key: key('slide') });
    if (swing === 'peck') moves.push({ verb: 'attack', name: t('move.peck'), key: key('attack') });
    if (swing === 'cleave') moves.push({ verb: 'cleave', name: t('move.cleave'), key: key('attack') });
    if (verbs.dash) moves.push({ verb: 'dash', name: t('move.dash'), key: key('dash') });
    return moves;
  }

  private startPrompt(): void {
    const { goal, teach } = this.level.def;
    // above the upper touch buttons (y 140+), even with all four moves listed
    this.prompt = label(this, CX, CY - 42, pressTo('run'), { scale: 2, origin: 0.5 });
    this.tweens.add({ targets: this.prompt, alpha: 0.4, duration: 500, yoyo: true, repeat: -1 });
    const sled = !!this.level.def.sled;
    const help = ({ verb, name, key }: Move) => (verb === 'jump' ? t(sled ? 'hud.help.sled' : 'hud.help.jump', { key })
      : verb === 'slide' ? t('hud.help.slide', { key })
      : verb === 'dash' ? t('hud.help.dash', { key, s: DASH.cooldownMs / 1000 })
      : t('hud.help.attack', { key, move: name }));
    const lines: [string, number][] = [
      [this.level.def.chase ? t('hud.chase') : goal ? t('hud.collect', { count: goal.count, items: t(goal.count === 1 ? ITEMS[goal.item].one : ITEMS[goal.item].many) }) : t('hud.beat'), UI.text],
      ...this.moves().map((m): [string, number] => (teach === m.verb ? [t('hud.newMove', { help: help(m) }), UI.gold] : [help(m), UI.dim])),
    ];
    if (teach === 'boink') lines.push([t('hud.newMove', { help: t('hud.help.boink') }), UI.gold]);
    const wrapped = lines.flatMap(([text, color]) => wrapText(text, GAME_W - 2 * HELP_MARGIN).map((line): [string, number] => [line, color]));
    this.help = wrapped.map(([text, color], i) => label(this, CX, CY - 22 + i * LINE_H, text, { origin: 0.5, color }));
  }

  private showPrompt(on: boolean): void {
    this.prompt.setVisible(on);
    for (const h of this.help) h.setVisible(on && !this.level.started);
  }

  private bindKeys(): void {
    const level = this.level;
    const togglePause = () => (level.scene.isPaused() ? level.resumeRun() : level.pauseRun());
    onPress(this, ['P', 'ESC'], togglePause);
    onPress(this, ['SPACE', 'ENTER'], () => level.resumeRun());
  }

  // Level's emitter outlives its restarts: unhook on its shutdown
  private listen(): void {
    const level = this.level;
    const hooks: LevelHook[] = [
      [LevelEvent.Pickup, (e: PickupEvent) => this.flyPickup(e)],
      [LevelEvent.Clear, (e: ClearEvent) => this.showClear(e)],
      [LevelEvent.Lives, (e: LivesEvent) => this.showLives(e)],
      [LevelEvent.Fail, () => this.showFail()],
      [LevelEvent.Boss, (s: BossState | null) => this.showBoss(s)],
      [LevelEvent.Say, (e: SayEvent) => this.say(e)],
      [LevelEvent.Banner, (e: BannerEvent) => this.banner(e)],
      [LevelEvent.Go, () => this.showPrompt(false)],
      [LevelEvent.Ready, () => this.showPrompt(true)],
      [LevelEvent.Pause, () => this.pause.show(true)],
      [LevelEvent.Resume, () => this.pause.show(false)],
    ];
    until(level, level.events, hooks);
    until(this, level.player, [[PlayerEvent.Boost, () => { if (this.speedo) this.speedo.boostUntil = level.time.now + SPEEDO.boostMs; }]]);
    level.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scene.stop());
  }

  private flyPickup({ item, count: n, goal, x, y }: PickupEvent): void {
    const g = this.goal;
    if (!g) return;
    const target = 'slots' in g ? g.slots[n - 1] : g.icon;
    const fly = this.add.image(x, y, textureOf(item, n - 1));
    this.tweens.add({
      targets: fly, x: target.x, y: target.y, duration: 380, ease: 'Cubic.in',
      onComplete: () => {
        fly.destroy();
        if ('slots' in g) target.setAlpha(1);
        else {
          g.count.setText(`${n}/${goal}`);
          this.placeIcon();
          // a flash, not a pop: scaling text would distort the pixel font
          g.count.setTint(0xffffff);
          this.time.delayedCall(120, () => g.count.setTint(UI.gold));
        }
        this.tweens.killTweensOf(target);
        target.setScale(1);
        this.tweens.add({ targets: target, scale: 1.3, duration: 70, yoyo: true });
      },
    });
  }

  private showClear({ time }: ClearEvent): void {
    this.timer.setText(fmt(time));
    this.panel(t('panel.clear', { level: t(this.level.def.name) }), fmt(time), 'continue');
  }

  private showFail(): void {
    this.timer.setText(fmt(this.level.elapsed));
    this.panel(this.level.def.chase ? t('panel.escaped') : t('panel.fail'), t('panel.tryAgain'), 'restart');
  }

  private panel(title: string, line: string, then: 'continue' | 'restart'): void {
    const cy = Math.round(CY - 20);
    // even, so it stays on whole pixels
    const w = 2 * Math.ceil(Math.max(220, textWidth(title, 2) + 24, textWidth(line, 2) + 24) / 2);
    const items: (Phaser.GameObjects.Graphics | Label)[] = [
      this.add.graphics().fillStyle(UI.panel, 0.8).fillRoundedRect(CX - w / 2, cy - 38, w, 84, 6),
      label(this, CX, cy - 22, title, { scale: 2, color: UI.gold, origin: 0.5 }),
      label(this, CX, cy + 2, line, { scale: 2, origin: 0.5 }),
    ];
    for (const [i, o] of items.entries()) {
      o.setAlpha(0);
      this.tweens.add({ targets: o, alpha: 1, delay: i * 90, duration: 150 });
    }
    const again = label(this, CX, cy + 56, pressTo(then), { origin: 0.5 }).setAlpha(0);
    this.tweens.add({ targets: again, alpha: 1, delay: RETRY_DELAY, duration: 200, onComplete: () => this.tweens.add({ targets: again, alpha: 0.4, duration: 500, yoyo: true, repeat: -1 }) });
  }
}
