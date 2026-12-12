import type { TextKey } from '../texts/en';
import type { TextVars } from '../language';
import type { CharacterId, Portraits } from './characters';
import type { AnimKey, ImageKey, MusicKey, SheetKey, TextureKey } from '../assets/manifest';
import type { sfx } from '../audio/sfx';
import type { BiomeId } from '../world/biomes';
import type { TrackKind } from '../puzzle';
import { RIVAL_IDS } from '../rivals';

// Positions are in screen px; an actor's (x, y) is its feet, y by default the ground line.

export type Emote = ImageKey extends infer K ? (K extends `emote.${infer E}` ? E : never) : never;
type Sound = { [K in keyof typeof sfx]: (typeof sfx)[K] extends () => void ? K : never }[keyof typeof sfx];

const BIRD_HEAD = { x: 8, top: 37 }, BROOD_HEAD = { x: 6, top: 25 };
/** px a Santa hat stands above the head */
const HAT = 5, HATTED = { ...BIRD_HEAD, top: BIRD_HEAD.top + HAT };
const RIDDEN = { jj: { x: -5, top: 38 }, bird: BIRD_HEAD };
const PAIR = { jj: { x: -4, top: 38 }, bird: BIRD_HEAD, flo: { x: -15, top: 37 } };

/** Heads that aren't at their sprite's top center: from the actor's feet, facing right, on the idle frame. */
export const HEADS: Partial<Record<TextureKey, Partial<Record<CharacterId, { x: number; top: number }>>>> = {
  'char.bird': RIDDEN,
  'char.bird_solo': { bird: BIRD_HEAD },
  'char.bird_pair': PAIR,
  'char.bird_hat': { ...RIDDEN, bird: HATTED },
  'char.bird_pair_xmas': PAIR,
  'char.bird_pair_hat': { ...PAIR, bird: HATTED },
  'char.rival_teal_plucked': { teal: BIRD_HEAD },
  'char.rival_teal_plucked_brood': { teal: BROOD_HEAD },
  'char.cat': { cat: { x: 4, top: 19 } },
  ...Object.fromEntries(RIVAL_IDS.map(r => [`char.rival_${r}`, { [r]: BIRD_HEAD }])),
  ...Object.fromEntries(RIVAL_IDS.map(r => [`char.rival_${r}_brood`, { [r]: BROOD_HEAD }])),
  ...Object.fromEntries(RIVAL_IDS.map(r => [`char.rival_${r}_hat`, { [r]: HATTED }])),
};

export interface ActorSpec {
  id: string;
  texture: TextureKey;
  anim?: AnimKey;
  x: number;
  y?: number;
  flip?: boolean;
  hidden?: boolean;
  depth?: number;
  scale?: number;
  thread?: boolean;
  tint?: number;
  /** turns about its center; (x, y) still its feet */
  rolls?: boolean;
}

export type Say = { say: CharacterId; text: TextKey; at?: string };

export type Beat =
  | Say
  /** `angle`: degrees */
  | { move: string; x?: number; y?: number; angle?: number; ms: number; ease?: string; anim?: AnimKey; then?: AnimKey; async?: boolean }
  /** `who`: whose head, on a sheet with several (default: the first in HEADS) */
  | { emote: string; icon: Emote; who?: CharacterId }
  | { wait: number }
  | { play: string; anim: AnimKey }
  | { show: string }
  | { hide: string }
  | { face: string; left: boolean }
  | { shake: number }
  | { sound: Sound }
  /** `y`: its title's middle (default: a little over the screen's) */
  | { caption: TextKey; sub?: TextKey; vars?: TextVars; ms?: number; y?: number }
  /** the banner of something got, as in a level: its name and icon */
  | { obtained: TextKey; icon: ImageKey | SheetKey }
  | { confetti: number }
  | { card: { title: TextKey; lines: TextKey[]; from?: TextKey } }
  /** the footprint puzzle: what's said as each track is picked */
  | { tracks: Record<TrackKind, Say> };

export const saysOf = (b: Beat): Say[] => ('say' in b ? [b] : 'tracks' in b ? Object.values(b.tracks) : []);

export interface CutsceneDef {
  stage: BiomeId;
  music?: MusicKey;
  /** whose portrait differs here, as Flo's in his Christmas sweater */
  portraits?: Portraits;
  /** no skip button and no Esc */
  unskippable?: boolean;
  actors: ActorSpec[];
  beats: Beat[];
}
