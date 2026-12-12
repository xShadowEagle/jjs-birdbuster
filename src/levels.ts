import type { TextKey } from './texts/en';
import type { Block } from './track/symbols';
import { MEADOW, MEADOW_INTRO } from './track/meadow';
import { WOODS, WOODS_INTRO } from './track/woods';
import { SWAMP, SWAMP_INTRO } from './track/swamp';
import { JUNGLE, JUNGLE_INTRO } from './track/jungle';
import { TOWER, TOWER_INTRO } from './track/tower';
import { NEST } from './track/nest';
import { SNOW, SNOW_FLO, SNOW_INTRO } from './track/snow';
import type { BossSpec } from './entities/enemies/Boss';
import type { Verbs } from './controls';
import type { BiomeId } from './world/biomes';
import type { MusicKey } from './assets/manifest';
import type { Portraits } from './story/characters';
import type { ItemId } from './items';

/** Speeds in px/s, and how fast they change in px/s each s. */
export interface Sled {
  /** what it starts at, and never falls below */
  start: number;
  /** on the ground it speeds up to this by `accel`; what's past it drains by `drain` */
  cruise: number;
  accel: number;
  drain: number;
  /** what boosts and ice speed it up to: a boink and a ramp by so much at once, ice by so much each s */
  max: number;
  boink: number;
  ramp: number;
  ice: number;
  /** how fast it slows down in a drift */
  drift: number;
  /** a burst holds this speed for `burstMs` */
  burst: number;
  burstMs: number;
  /** the share of its speed a crash costs */
  crash: number;
  /** px the picture goes down for each px right */
  slope: number;
}

/** A jingle to catch up with, instead of a goal. */
export interface ChaseDef {
  /** px/s it goes at; `lead`, `escape`, `hit` and `fall` are s at this pace */
  pace: number;
  lead: number;
  /** the lead it gets away at */
  escape: number;
  /** what a hit and a fall add to the lead */
  hit: number;
  fall: number;
  /** picked up, it bursts the sled */
  item: ItemId;
  /** comes once, when half the lead is gone */
  halfway: Block;
}

export interface LevelDef {
  name: TextKey;
  biome: BiomeId;
  music: MusicKey;
  rainbowMusic?: MusicKey;
  goal?: { item: ItemId; count: number; oneIn?: number };
  /** none: can't be hurt */
  lives?: number;
  verbs: Verbs;
  /** a move to show as new on the start screen; `boink`: a sled's bounce off a snowman */
  teach?: keyof Verbs | 'boink';
  intro?: Block;
  blocks: Block[];
  bosses?: BossSpec[];
  chase?: ChaseDef;
  /** the bird rides a sled: it speeds up by itself, and off snowmen and ramps */
  sled?: Sled;
  /** whose portrait differs here, as in a cutscene */
  portraits?: Portraits;
  /** seen smaller, to see more of the level (`WIDE`) */
  wide?: boolean;
}

const DEFS = {
  l1: { name: 'level.l1', biome: 'meadow', music: 'meadow', goal: { item: 'feather', count: 20 }, verbs: {}, intro: MEADOW_INTRO, blocks: MEADOW },
  l2: {
    name: 'level.l2', biome: 'woods', music: 'woods', goal: { item: 'berry', count: 10 }, lives: 3,
    verbs: { slide: true }, teach: 'slide', intro: WOODS_INTRO, blocks: WOODS,
  },
  l3: {
    name: 'level.l3', biome: 'swamp', music: 'swamp', goal: { item: 'firefly', count: 10, oneIn: 2 }, lives: 3,
    verbs: { slide: true, attack: true }, teach: 'attack', intro: SWAMP_INTRO, blocks: SWAMP,
  },
  l4: {
    name: 'level.l4', biome: 'jungle', music: 'jungle', goal: { item: 'coconut', count: 10, oneIn: 2 }, lives: 3,
    verbs: { slide: true, cleave: true }, teach: 'cleave', intro: JUNGLE_INTRO, blocks: JUNGLE,
  },
  l5: {
    name: 'level.l5', biome: 'tower', music: 'tower', goal: { item: 'key', count: 3, oneIn: 4 }, lives: 3,
    verbs: { slide: true, cleave: true, dash: true }, teach: 'dash', intro: TOWER_INTRO, blocks: TOWER,
  },
  chase: {
    name: 'level.chase', biome: 'snow', music: 'woods', wide: true, portraits: { flo: 'portrait.flo_xmas' },
    chase: { pace: 150, lead: 54, escape: 90, hit: 2, fall: 6, item: 'bauble', halfway: SNOW_FLO },
    sled: { start: 150, cruise: 225, max: 300, accel: 50, boink: 25, ramp: 25, drain: 15, ice: 125, drift: 225, burst: 350, burstMs: 3000, crash: 1 / 3, slope: 0.08 },
    verbs: {}, teach: 'boink', intro: SNOW_INTRO, blocks: SNOW,
  },
  boss: {
    name: 'level.boss', biome: 'nest', music: 'boss', rainbowMusic: 'rainbow', lives: 3,
    verbs: { slide: true, cleave: true, dash: true }, blocks: NEST,
    bosses: [
      { rival: 'gray', hp: 3, swoopSpeed: 240, hoverMs: 1600 },
      { rival: 'teal', hp: 4, swoopSpeed: 280, hoverMs: 1300 },
      { rival: 'lime', hp: 5, swoopSpeed: 320, hoverMs: 1000 },
    ],
  },
} satisfies Record<string, LevelDef>;

export type LevelId = keyof typeof DEFS;
export const LEVELS: Record<LevelId, LevelDef> = DEFS;
