import Phaser from 'phaser';
import { GAME_H, GAME_W } from '../constants';
import { PUZZLE, TRACKS, TRACK_REACH, type TrackKind } from '../puzzle';
import { UI } from './colors';
import { label } from './text';
import { tex } from '../assets/keys';
import { sfx } from '../audio/sfx';
import { t } from '../language';
import { isTouchScreen } from '../device';

/** px: the brush's radius, and how far a press may move and still pick */
const BRUSH = { r: 7, tap: 4 };
/** px a side of the close-up, and the hint above it */
const FRAME = 6, HINT_GAP = 12;
/** px from a row's middle a pick still means it */
const ROW_REACH = 15;
/** px/s, on the arrow keys */
const RING_SPEED = 90;
/** the share of a track's prints that must be uncovered before it can be picked */
const FOUND = 0.6;
/** px a side of the grid that remembers what's brushed */
const CELL = 2;
/** px brushed between two swishes */
const SWISH_PX = 24;
/** what lies on the snow, in turn */
const CLUTTER = ['puzzle.sprig', 'puzzle.branch', 'puzzle.cone'] as const;
const CLUTTERED = 6;

interface Piece { image: Phaser.GameObjects.Image; bounds: Phaser.Geom.Rectangle; gone: boolean }

/** The arrival's footprint puzzle (docs/stack.md, section Scenes & Story). `remark` says a track's line, then calls `then`. */
export default class TracksPuzzle {
  readonly left = (GAME_W - PUZZLE.w) / 2;
  readonly top = Math.floor((GAME_H - PUZZLE.h) / 2);
  readonly rows = Phaser.Utils.Array.Shuffle<TrackKind>(['cat', 'rabbit', 'bird']);
  readonly found = new Set<TrackKind>();
  private readonly parts: Phaser.GameObjects.GameObject[] = [];
  private readonly snow: Phaser.GameObjects.RenderTexture;
  private readonly brush: Phaser.GameObjects.Graphics;
  private readonly cleared = new Uint8Array((PUZZLE.w / CELL) * (PUZZLE.h / CELL));
  private readonly clutter: Piece[] = [];
  private readonly ring?: Phaser.GameObjects.Image;
  /** where the ring points, between whole px on the arrow keys */
  private readonly aim = { x: 0, y: 0 };
  private readonly cursorWas: string;
  private cursorHidden = false;
  private readonly keys?: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>;
  private stroke?: { x: number; y: number; moved: number };
  private swished = 0;
  private busy = false;
  private over = false;

  constructor(private readonly scene: Phaser.Scene, depth: number, private readonly remark: (kind: TrackKind, then: () => void) => void, private readonly solved: () => void) {
    this.cursorWas = scene.input.manager.defaultCursor;
    const { left, top } = this, { w, h } = PUZZLE, f = FRAME;
    const add = <T extends Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Depth>(o: T, d = 0): T => { this.parts.push(o.setDepth(depth + d)); return o; };
    add(scene.add.rectangle(0, 0, GAME_W, GAME_H, UI.panel, 0.5).setOrigin(0));
    add(scene.add.graphics().fillStyle(UI.panel).fillRect(left - f, top - f, w + 2 * f, h + 2 * f).lineStyle(2, UI.gold).strokeRect(left - f + 1, top - f + 1, w + 2 * f - 2, h + 2 * f - 2));
    add(scene.add.image(left, top, tex('puzzle.ground')).setOrigin(0));
    this.rows.forEach((kind, i) => add(scene.add.image(left, top + PUZZLE.rows[i] - TRACK_REACH, tex(`puzzle.track_${kind}`)).setOrigin(0)));
    this.snow = add(scene.add.renderTexture(left, top, w, h).setOrigin(0));
    this.snow.stamp(tex('puzzle.snow'), undefined, 0, 0, { originX: 0, originY: 0 });
    this.snow.render();
    this.brush = scene.make.graphics({}, false).fillStyle(0xffffff).fillCircle(0, 0, BRUSH.r);
    for (let i = 0; i < CLUTTERED; i++) {
      // on the rows, so they hide prints; never turned, as their shadows fall down and right
      const image = add(scene.add.image(0, 0, tex(CLUTTER[i % CLUTTER.length])).setOrigin(0), 0.1);
      const row = (i + Math.floor(i / 3)) % 3, x = left + 16 + i * 32 + Math.floor(Math.random() * 16), y = top + PUZZLE.rows[row] + Math.floor(Math.random() * 9) - 4;
      image.setPosition(Phaser.Math.Clamp(x - (image.width >> 1), left, left + w - image.width), Phaser.Math.Clamp(y - (image.height >> 1), top, top + h - image.height));
      this.clutter.push({ image, bounds: image.getBounds(), gone: false });
    }
    add(label(scene, GAME_W / 2, top - f - HINT_GAP, t(isTouchScreen() ? 'puzzle.touch' : 'puzzle.keys'), { origin: [0.5, 1] }), 0.2);
    if (!isTouchScreen()) {
      // its middle pixel's left top corner on the point it aims at
      this.ring = add(scene.add.image(0, 0, tex('puzzle.pointer'), 0).setOrigin(9 / 19), 0.3);
      this.aimAt(left + w / 2, top + h / 2);
      this.keys = scene.input.keyboard!.addKeys({ up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT' }) as typeof this.keys;
    }
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, this.down, this);
    scene.input.on(Phaser.Input.Events.POINTER_MOVE, this.move, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.up, this);
    scene.input.keyboard?.on('keydown-SPACE', this.pickAtRing, this);
    scene.input.keyboard?.on('keydown-ENTER', this.pickAtRing, this);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.update, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.unhook, this);
  }

  /** for the play-tests: as if the cat's track was picked */
  solve(): void { this.close(); }

  private inside(x: number, y: number): boolean {
    return x >= this.left && y >= this.top && x < this.left + PUZZLE.w && y < this.top + PUZZLE.h;
  }

  private down(p: Phaser.Input.Pointer): void {
    if (this.busy) return;
    this.stroke = { x: p.x, y: p.y, moved: 0 };
    this.brushAt(p.x, p.y);
    this.finishBrushing();
  }

  private move(p: Phaser.Input.Pointer): void {
    if (this.ring) {
      const inside = this.inside(p.x, p.y);
      if (inside) this.aimAt(p.x, p.y);
      this.hideCursor(inside);
    }
    const s = this.stroke;
    if (!s || !p.isDown || this.busy) return;
    this.brushAlong(s.x, s.y, p.x, p.y);
    s.moved += Math.hypot(p.x - s.x, p.y - s.y);
    s.x = p.x;
    s.y = p.y;
  }

  private up(p: Phaser.Input.Pointer): void {
    const s = this.stroke;
    this.stroke = undefined;
    if (s && s.moved < BRUSH.tap && this.inside(p.x, p.y)) this.pick(p.y);
  }

  private update(_: number, delta: number): void {
    const { ring, keys: k, aim } = this;
    if (!ring || !k) return;
    const dx = (k.right.isDown ? 1 : 0) - (k.left.isDown ? 1 : 0), dy = (k.down.isDown ? 1 : 0) - (k.up.isDown ? 1 : 0);
    const keyed = !this.busy && (dx !== 0 || dy !== 0);
    ring.setFrame(keyed || (this.stroke && !this.busy) ? 1 : 0);
    if (!keyed) return;
    const step = (RING_SPEED * Math.min(delta, 50)) / 1000;
    const x = Phaser.Math.Clamp(aim.x + dx * step, this.left, this.left + PUZZLE.w - 1), y = Phaser.Math.Clamp(aim.y + dy * step, this.top, this.top + PUZZLE.h - 1);
    this.brushAlong(aim.x, aim.y, x, y);
    this.aimAt(x, y);
  }

  private aimAt(x: number, y: number): void {
    this.aim.x = x;
    this.aim.y = y;
    this.ring?.setPosition(Math.round(x), Math.round(y));
  }

  /** the ring stands in for the mouse's cursor over the close-up */
  private hideCursor(hide: boolean): void {
    if (hide === this.cursorHidden) return;
    this.cursorHidden = hide;
    this.scene.input.setDefaultCursor(hide ? 'none' : this.cursorWas);
  }

  private pickAtRing(): void {
    if (this.ring) this.pick(this.aim.y);
  }

  brushAlong(x0: number, y0: number, x1: number, y1: number): void {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2));
    for (let i = 1; i <= n; i++) this.brushAt(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n);
    this.swished += Math.hypot(x1 - x0, y1 - y0);
    if (this.swished >= SWISH_PX) { this.swished = 0; sfx.swish(); }
    this.finishBrushing();
  }

  /** shows once `finishBrushing` renders */
  private brushAt(x: number, y: number): void {
    if (!this.inside(x, y)) return;
    const lx = Math.round(x - this.left), ly = Math.round(y - this.top);
    this.snow.erase(this.brush, lx, ly);
    const r = BRUSH.r / CELL, cx = lx / CELL, cy = ly / CELL, cols = PUZZLE.w / CELL, lines = PUZZLE.h / CELL;
    for (let j = Math.max(0, Math.floor(cy - r)); j <= Math.min(lines - 1, cy + r); j++) {
      for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(cols - 1, cx + r); i++) if (Math.hypot(i + 0.5 - cx, j + 0.5 - cy) <= r) this.cleared[j * cols + i] = 1;
    }
    for (const piece of this.clutter) {
      const b = piece.bounds, dx = Math.max(b.left - x, 0, x - b.right), dy = Math.max(b.top - y, 0, y - b.bottom);
      if (!piece.gone && Math.hypot(dx, dy) < BRUSH.r / 2) this.flick(piece, x);
    }
  }

  private finishBrushing(): void {
    this.snow.render();
    this.rows.forEach((kind, row) => {
      if (this.found.has(kind) || this.uncovered(kind, row) < FOUND) return;
      this.found.add(kind);
      sfx.pickup(this.found.size - 1);
    });
  }

  private flick(piece: Piece, x: number): void {
    piece.gone = true;
    sfx.pop();
    const img = piece.image.setOrigin(0.5).setPosition(piece.bounds.centerX, piece.bounds.centerY), away = Math.sign(img.x - x) || 1;
    this.scene.tweens.add({ targets: img, x: img.x + away * 30, y: img.y - 14, angle: img.angle + away * 180, alpha: 0, duration: 350, ease: 'Quad.out' });
  }

  /** the share of a track's prints the snow's off, with nothing lying on them */
  private uncovered(kind: TrackKind, row: number): number {
    const prints = TRACKS[kind], cols = PUZZLE.w / CELL;
    const seen = prints.filter(p => {
      const x = p.x, y = PUZZLE.rows[row] + p.y;
      if (!this.cleared[Math.floor(y / CELL) * cols + Math.floor(x / CELL)]) return false;
      return !this.clutter.some(c => !c.gone && c.bounds.contains(this.left + x, this.top + y));
    });
    return seen.length / prints.length;
  }

  pick(y: number): void {
    const kind = this.rows[PUZZLE.rows.findIndex(r => Math.abs(this.top + r - y) <= ROW_REACH)];
    if (this.busy || this.over || kind === undefined || !this.found.has(kind)) return;
    this.busy = true;
    this.remark(kind, () => {
      this.busy = false;
      if (kind === 'cat') this.close();
    });
  }

  private close(): void {
    if (this.over) return;
    this.over = true;
    this.unhook();
    this.scene.tweens.add({ targets: this.parts, alpha: 0, duration: 250, onComplete: () => this.parts.forEach(o => o.destroy()) });
    this.solved();
  }

  private unhook(): void {
    const { input, events } = this.scene;
    input.off(Phaser.Input.Events.POINTER_DOWN, this.down, this);
    input.off(Phaser.Input.Events.POINTER_MOVE, this.move, this);
    input.off(Phaser.Input.Events.POINTER_UP, this.up, this);
    input.keyboard?.off('keydown-SPACE', this.pickAtRing, this);
    input.keyboard?.off('keydown-ENTER', this.pickAtRing, this);
    this.hideCursor(false);
    if (this.keys) for (const k of Object.values(this.keys)) input.keyboard?.removeKey(k, true);
    events.off(Phaser.Scenes.Events.UPDATE, this.update, this);
    events.off(Phaser.Scenes.Events.SHUTDOWN, this.unhook, this);
    this.brush.destroy();
  }
}
