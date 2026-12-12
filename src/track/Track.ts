import Phaser from 'phaser';
import { DROP_BEHIND, DEPTH, GAME_W, GAME_H, GROUND_Y, SLIDE_HEADROOM, TILE } from '../constants';
import { groundStrip } from '../world/ground';
import type { Biome } from '../world/biomes';
import type Pickups from '../entities/Pickups';
import { isEnemySymbol, type EnemySymbol } from '../entities/Enemies';
import type Enemies from '../entities/Enemies';
import { overlaps, type Box } from '../geom';
import { ITEMS, type ItemId } from '../items';
import { SYMBOLS, blockWidth, bottomRow, isBlockSymbol, type Block, type BlockSymbol, type PickupSymbol, type SymbolRule } from './symbols';

interface Placed { endX: number; objects: Phaser.GameObjects.GameObject[]; hazardCount: number; spanCount: number; patchCount: number }
interface Span { x0: number; x1: number }
/** ice or a drift on the ground */
interface Patch extends Span { kind: 'ice' | 'drift' }

/** px a drift's foot sits in the ground */
const DRIFT_SINK = 3;

type TrackSymbol = Exclude<BlockSymbol, EnemySymbol | PickupSymbol>;

const BRANCH_INSET_X = 3, BRANCH_INSET_Y = 2;

const AHEAD = GAME_W;
const SAFE_IN = 12;
/** spots in an item's shuffled bag: `bearing` of them get one */
const BEARING_BAG = 6;

export default class Track {
  readonly ground: Phaser.Physics.Arcade.StaticGroup;
  readonly platforms: Phaser.Physics.Arcade.StaticGroup;
  private readonly hazards: Box[] = [];
  private readonly spans: Span[] = [];
  private readonly patches: Patch[] = [];

  private readonly placed: Placed[] = [];
  private bag: Block[] = [];
  private nextX = 0;
  private tier = 0;
  private prev: Block | null = null;
  private queued?: Block;
  private readonly asked = new Set<Block>();
  private readonly bearing = new Map<ItemId, boolean[]>();
  /** where each lone item last came */
  private readonly loneAt = new Map<ItemId, number>();

  constructor(private readonly scene: Phaser.Scene, private readonly biome: Biome, private readonly blocks: Block[],
    private readonly things: { pickups: Pickups; enemies: Enemies; scenery?: Phaser.GameObjects.Layer; cover?: Phaser.GameObjects.Layer }, intro?: Block) {
    if (!blocks.some(b => b.tier <= 1)) throw new Error('Track needs at least one tier-1 block');
    this.ground = scene.physics.add.staticGroup();
    this.platforms = scene.physics.add.staticGroup();
    if (intro) this.place(intro, true);
  }

  update(camLeft: number): void {
    while (this.nextX < camLeft + GAME_W + AHEAD) this.place(this.nextBlock());
    while (this.placed.length && this.placed[0].endX < camLeft - DROP_BEHIND) {
      const gone = this.placed.shift()!;
      for (const o of gone.objects) o.destroy();
      // these lists are in the order blocks were placed: the oldest block's come first
      this.hazards.splice(0, gone.hazardCount);
      this.spans.splice(0, gone.spanCount);
      this.patches.splice(0, gone.patchCount);
    }
  }

  /** `block` comes next, the first time it's asked for. */
  once(block: Block): void {
    if (this.asked.has(block)) return;
    this.asked.add(block);
    this.queued = block;
  }

  get layout(): { ground: readonly Span[]; pits: readonly Span[]; hazards: readonly Box[]; patches: readonly Patch[] } {
    const pits = this.spans.flatMap((s, i) => (this.spans[i + 1]?.x0 > s.x1 ? [{ x0: s.x1, x1: this.spans[i + 1].x0 }] : []));
    return { ground: this.spans, pits, hazards: this.hazards, patches: this.patches };
  }

  patchAt(x: number): Patch['kind'] | undefined {
    return this.patches.find(p => x >= p.x0 && x < p.x1)?.kind;
  }

  respawnX(x: number): number {
    const span = this.spans.find(s => s.x1 > x + TILE);
    return span ? Math.max(x, span.x0 + SAFE_IN) : x;
  }

  hurts(box: Box): boolean {
    return this.hazards.some(h => overlaps(h, box));
  }

  private nextBlock(): Block {
    const queued = this.queued;
    if (queued) { this.queued = undefined; return queued; }
    if (this.bag.length === 0) {
      const above = this.blocks.filter(b => b.tier > this.tier);
      if (above.length) this.tier = Math.min(...above.map(b => b.tier));
      this.bag = Phaser.Utils.Array.Shuffle(above.length ? this.blocks.filter(b => b.tier === this.tier) : [...this.blocks]);
      if (this.bag.length > 1 && this.bag[this.bag.length - 1] === this.prev) this.bag.unshift(this.bag.pop()!);
    }
    return (this.prev = this.bag.pop()!);
  }

  private bears(item: ItemId, share: number): boolean {
    let bag = this.bearing.get(item);
    if (!bag?.length) this.bearing.set(item, bag = Phaser.Utils.Array.Shuffle(Array.from({ length: BEARING_BAG }, (_, i) => i < Math.round(share * BEARING_BAG))));
    return bag.pop()!;
  }

  private place(block: Block, intro = false): void {
    const x0 = this.nextX, hazards0 = this.hazards.length, spans0 = this.spans.length, patches0 = this.patches.length;
    const objects = [...this.layGround(block, x0), ...this.placeSymbols(block, x0, intro)];
    this.nextX = x0 + blockWidth(block) * TILE;
    this.placed.push({ endX: this.nextX, objects, hazardCount: this.hazards.length - hazards0, spanCount: this.spans.length - spans0, patchCount: this.patches.length - patches0 });
  }

  private layGround(block: Block, x0: number): Phaser.GameObjects.GameObject[] {
    const s = this.scene, biome = this.biome, w = blockWidth(block);
    const gtex = s.textures.get(biome.ground).getSourceImage(), over = biome.groundOverhang ?? 0;
    const bottom = bottomRow(block);
    const strips: Phaser.GameObjects.GameObject[] = [];
    for (let c = 0; c < w; c++) {
      if (bottom[c] === '_') continue;
      let e = c;
      while (e + 1 < w && bottom[e + 1] !== '_') e++;
      const gx = x0 + c * TILE, gw = (e - c + 1) * TILE;
      const ground = groundStrip(s, biome, gx, gw).setDepth(DEPTH.ground);
      ground.tilePositionX = gx % gtex.width;
      this.ground.add(ground);
      this.things.scenery?.add(ground);
      (ground.body as Phaser.Physics.Arcade.StaticBody).setSize(gw, gtex.height - over, false).setOffset(0, over);
      strips.push(ground);
      this.spans.push({ x0: gx, x1: gx + gw });
      c = e;
    }
    return strips;
  }

  private placeSymbols(block: Block, x0: number, intro: boolean): Phaser.GameObjects.GameObject[] {
    const s = this.scene, biome = this.biome;
    const objects: Phaser.GameObjects.GameObject[] = [];
    const plankH = s.textures.get(biome.plank).getSourceImage().height;
    // a lone item may only come at one of its spots in the block, picked at random
    const loneSpot = new Map<ItemId, number>(), seen = new Map<ItemId, number>();
    for (const ch of block.rows.join('')) {
      const item = isBlockSymbol(ch) ? (SYMBOLS[ch] as SymbolRule).pickup : undefined;
      if (item && ITEMS[item].lone) loneSpot.set(item, (loneSpot.get(item) ?? 0) + 1);
    }
    for (const [item, n] of loneSpot) loneSpot.set(item, Phaser.Math.Between(0, n - 1));

    block.rows.forEach((line, i) => {
      const row = block.rows.length - i;            // 1 = just above the ground
      const top = GROUND_Y - row * TILE;
      for (let c = 0; c < line.length; c++) {
        const ch = line[c], x = x0 + c * TILE;
        if (!isBlockSymbol(ch)) throw new Error(`Block "${block.name}" has an unknown symbol '${ch}' (track/symbols.ts)`);
        const rule: SymbolRule = SYMBOLS[ch];
        if (isEnemySymbol(ch)) { this.things.enemies.spawn(ch, x + TILE / 2, top + TILE / 2); continue; }
        if (rule.pickup) {
          const item = rule.pickup, { plant, bearing = 1, lone } = ITEMS[item], spot = seen.get(item) ?? 0;
          seen.set(item, spot + 1);
          if (plant) objects.push(s.add.image(x + TILE / 2, GROUND_Y + 1, plant).setOrigin(0.5, 1).setDepth(DEPTH.decor));
          const bears = lone
            ? !intro && spot === loneSpot.get(item) && x - (this.loneAt.get(item) ?? -Infinity) >= lone.apart && this.bears(item, bearing)
            : intro || bearing >= 1 || this.bears(item, bearing);
          if (!bears) continue;
          this.things.pickups.place(item, x + TILE / 2, top + TILE / 2);
          if (lone) this.loneAt.set(item, x);
          continue;
        }
        const sym = ch as TrackSymbol;
        switch (sym) {
          case '.':
          case '_':
            break;
          case '=': {
            let end = c;
            while (line[end + 1] === '=') end++;
            const plank = s.add.tileSprite(x, top, (end - c + 1) * TILE, plankH, biome.plank).setOrigin(0).setDepth(DEPTH.plank);
            this.platforms.add(plank);
            this.things.scenery?.add(plank);
            const b = plank.body as Phaser.Physics.Arcade.StaticBody;
            b.checkCollision.down = b.checkCollision.left = b.checkCollision.right = false;
            objects.push(plank);
            c = end;
            break;
          }
          case '-':
          case '^': {
            let end = c;
            while (line[end + 1] === sym) end++;
            const kind = sym === '-' ? 'ice' : 'drift', key = biome[kind];
            if (!key) throw new Error(`Block "${block.name}" has ${kind}, but the biome has no ${kind} art`);
            const w = (end - c + 1) * TILE, h = s.textures.get(key).getSourceImage().height;
            // ice lies on the ground's snow; a drift heaps up on it, in front of the bird
            const strip = kind === 'ice'
              ? s.add.tileSprite(x, GROUND_Y - 1, w, h, key).setOrigin(0).setDepth(DEPTH.ice)
              : s.add.tileSprite(x, GROUND_Y + DRIFT_SINK - h, w, h, key).setOrigin(0).setDepth(DEPTH.drift);
            (kind === 'ice' ? this.things.scenery : this.things.cover)?.add(strip);
            this.patches.push({ kind, x0: x, x1: x + w });
            objects.push(strip);
            c = end;
            break;
          }
          case '~':
            if (!biome.lowBranch) throw new Error(`Block "${block.name}" has a low branch, but the biome has no lowBranch art`);
            objects.push(...this.hangBranch(x, top + TILE, biome.lowBranch));
            break;
          case 'f':
          case 'b': {
            const set = sym === 'b' ? biome.decor.large : biome.decor.small;
            const key = set[(x / TILE) % set.length];
            objects.push(s.add.image(x + TILE / 2, GROUND_Y + 1, key).setOrigin(0.5, 1).setDepth(DEPTH.decor));
            break;
          }
          default: {
            const unplaced: never = sym;
            throw new Error(`Track can't place '${String(unplaced)}'`);
          }
        }
      }
    });
    return objects;
  }

  private hangBranch(x: number, rowBottom: number, art: NonNullable<Biome['lowBranch']>): Phaser.GameObjects.GameObject[] {
    const s = this.scene, leaves = rowBottom - (SLIDE_HEADROOM - TILE), cx = x + TILE / 2;
    const artW = s.textures.get(art.tile).getSourceImage().width;
    const parts: Phaser.GameObjects.GameObject[] = [s.add.image(cx, leaves, art.end).setOrigin(0.5, 1).setDepth(DEPTH.branch)];
    if (leaves - TILE > 0) parts.push(s.add.tileSprite(Math.round(cx - artW / 2), 0, artW, leaves - TILE, art.tile).setOrigin(0).setDepth(DEPTH.branch));
    this.hazards.push({ x: x + BRANCH_INSET_X, y: -GAME_H, w: TILE - BRANCH_INSET_X * 2, h: rowBottom - BRANCH_INSET_Y + GAME_H });
    return parts;
  }
}
