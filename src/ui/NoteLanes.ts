import Phaser from 'phaser';
import { DEPTH } from '../constants';
import { UI } from './colors';
import { tex } from '../assets/keys';
import type { Lane } from '../songs';
import type { Note } from '../scenes/Song';

const LANE_X = [62, 164] as const;
const LANE = { halfW: 14, top: 14, ringY: 272 };
const LANE_BOTTOM = LANE.ringY + 12;
const LANE_DOTS = 0x8e86c4;
/** s a note takes from the top of its lane to the ring */
export const LEAD = 2.4;
const FALL = (LANE.ringY - LANE.top) / LEAD;
/** s before its beat a note is drawn, from just above its lane */
const SHOWN = LEAD + 0.3;
/** px under the ring a note starts to fade, and how many more it takes */
const FADE = { below: 8, over: 24 };
/** frames: a lane's own note and tail are its number */
export const NOTE = { missed: 2, gold: 3 };
const RING = { idle: 0, sung: 1, held: 2, missed: 3 };
/** px in its frame: a note's head */
export const HEAD = { x: 6, y: 13 };
/** px in their frames: a ring's middle, a tail's middle */
const RING_MID = 13, TAIL = { mid: 3, w: 7 };
const FLASH_MS = 120;
const DIM = 0.4;

/** The song's two lanes: notes fall down them to their rings. */
export default class NoteLanes {
  private readonly rings: Phaser.GameObjects.Image[];
  /** shown from the first on each frame, the rest hidden */
  private readonly heads: Phaser.GameObjects.Image[] = [];
  private readonly tails: Phaser.GameObjects.TileSprite[] = [];
  private readonly flashes: Record<Lane, { until: number; frame: number }> = { 0: { until: 0, frame: 0 }, 1: { until: 0, frame: 0 } };

  constructor(private readonly scene: Phaser.Scene) {
    this.drawLanes();
    // over a note held on it
    this.rings = LANE_X.map(x => scene.add.image(x, LANE.ringY, tex('ui.note_ring'), RING.idle).setDisplayOrigin(RING_MID, RING_MID).setDepth(DEPTH.fx + 0.1));
  }

  flash(lane: Lane, ring: 'sung' | 'missed'): void {
    this.flashes[lane] = { until: this.scene.time.now + FLASH_MS, frame: RING[ring] };
  }

  postpone(ms: number): void {
    for (const f of Object.values(this.flashes)) f.until += ms;
  }

  /** `now`: the song's clock, in s; `held`: whether a key or a pointer holds the lane down */
  draw(notes: readonly Note[], now: number, dimmed: boolean, held: (lane: Lane) => boolean): void {
    const dim = dimmed ? DIM : 1;
    this.drawNotes(notes, now, dim);
    this.drawRings(dim, held);
  }

  private yOf(t: number, now: number): number {
    return Math.round(LANE.ringY - (t - now) * FALL);
  }

  private drawLanes(): void {
    const g = this.scene.add.graphics().setDepth(DEPTH.fx - 0.5);
    for (const x of LANE_X) {
      g.fillStyle(UI.panel, 0.4).fillRect(x - LANE.halfW, LANE.top, LANE.halfW * 2 + 1, LANE_BOTTOM - LANE.top);
      g.fillStyle(LANE_DOTS, 0.6);
      for (let y = LANE.top; y < LANE_BOTTOM; y += 2) g.fillRect(x, y, 1, 1);
    }
  }

  private drawRings(dim: number, held: (lane: Lane) => boolean): void {
    for (const lane of [0, 1] as const) {
      const f = this.flashes[lane], flashing = this.scene.time.now < f.until, down = held(lane);
      if (!flashing && !down) f.frame = RING.idle;
      // a press with no note stays gray until it's let go
      this.rings[lane].setFrame(flashing || f.frame === RING.missed ? f.frame : down ? RING.held : RING.idle).setAlpha(dim);
    }
  }

  private drawNotes(notes: readonly Note[], now: number, dim: number): void {
    let heads = 0, tails = 0;
    for (const n of notes) {
      if (n.t - now > SHOWN) break;
      if (n.result === 'hit' && !n.holding && n.dropAt === undefined) continue;
      const frame = n.result === 'miss' || n.dropAt !== undefined ? NOTE.missed : n.lane, x = LANE_X[n.lane];
      // its lowest point: the head, held on the ring, or where a held note was let go of
      const low = n.holding ? LANE.ringY : this.yOf(n.dropAt ?? n.t, now);
      const alpha = dim * Phaser.Math.Clamp(1 - (low - LANE.ringY - FADE.below) / FADE.over, 0, 1);
      if (alpha <= 0) continue;
      if (n.hold) {
        const top = Math.max(LANE.top, this.yOf(n.end, now));
        if (low > top) this.tail(tails++).setPosition(x - TAIL.mid, top).setSize(TAIL.w, low - top).setFrame(frame).setAlpha(alpha);
      }
      if (n.dropAt === undefined && low >= LANE.top) this.head(heads++).setPosition(x, low).setFrame(frame).setAlpha(alpha);
    }
    for (const h of this.heads.slice(heads)) h.setVisible(false);
    for (const tl of this.tails.slice(tails)) tl.setVisible(false);
  }

  /** the `i`th, made when first needed */
  private head(i: number): Phaser.GameObjects.Image {
    this.heads[i] ??= this.scene.add.image(0, 0, tex('ui.note')).setDisplayOrigin(HEAD.x, HEAD.y).setDepth(DEPTH.fx);
    return this.heads[i].setVisible(true);
  }

  private tail(i: number): Phaser.GameObjects.TileSprite {
    this.tails[i] ??= this.scene.add.tileSprite(0, 0, TAIL.w, 1, tex('ui.note_tail')).setOrigin(0).setDepth(DEPTH.fx - 0.1);
    return this.tails[i].setVisible(true);
  }
}
