import { CAT_TREE_TOP, GROUND_Y } from '../../constants';
import type { LevelId } from '../../levels';
import type { SongId } from '../../songs';
import { RIVAL_IDS, type RivalId } from '../../rivals';
import { levelNumber, nameOf } from '../flow';
import type { ActorSpec, Beat } from '../cutscene';

export const RIDER: ActorSpec = { id: 'rider', texture: 'char.bird', anim: 'run', x: -30 };

export const riderIn = (x = 170, ms = 1200): Beat => ({ move: 'rider', x, ms, anim: 'run', then: 'idle', ease: 'Quad.out' });

export const riderOut: Beat = { move: 'rider', x: 470, ms: 1300, anim: 'run', ease: 'Quad.in' };

export const levelCard = (id: LevelId | SongId): Beat => ({
  caption: 'cutscene.level',
  vars: { n: levelNumber(id) },
  sub: nameOf(id),
});

export const PICNIC: ActorSpec = { id: 'picnic', texture: 'prop.picnic', x: 196 };

const FAR = 0x8c84b8;
/** its firs dimmed, so a tree in front stands out */
export const forest = (): ActorSpec[] => [
  { id: 'fir_left', texture: 'world.snow.fir', x: 22, y: GROUND_Y + 1, depth: -1.6, tint: FAR },
  { id: 'fir_right', texture: 'world.snow.fir', x: 394, y: GROUND_Y + 1, depth: -1.6, tint: FAR },
  { id: 'firling_left', texture: 'world.snow.fir_small', x: 150, y: GROUND_Y + 1, depth: -1.6, tint: FAR },
  { id: 'firling_right', texture: 'world.snow.fir_small', x: 322, y: GROUND_Y + 1, depth: -1.6, tint: FAR },
  { id: 'heap', texture: 'world.snow.mound_big', x: 44, y: GROUND_Y + 1, depth: -0.9 },
];

/** The rivals' bare fir, behind the ground. */
export const bareFir = (x: number): ActorSpec => ({ id: 'fir', texture: 'prop.fir', x, y: GROUND_Y + 1, depth: -1.2 });

/** A rival in a Santa hat. */
export const hatted = (id: RivalId, x: number, flip = false): ActorSpec => ({ id, texture: `char.rival_${id}_hat`, anim: `${id}_hat_idle`, x, flip });

/** The cat asleep on its tree. */
export const catTree = (x: number): ActorSpec[] => [
  { id: 'tree', texture: 'prop.cat_tree', x, y: GROUND_Y + 1 },
  { id: 'cat', texture: 'char.cat', anim: 'cat_sleep', x, y: GROUND_Y - CAT_TREE_TOP, depth: 1 },
];

export const TOWER_X = 310;
export const TOWER: ActorSpec = { id: 'tower', texture: 'world.tower.gate', x: TOWER_X, depth: -2 };

const LOCK_DX = 11;
export const LOCK_Y = GROUND_Y - 14;
export const lockX = (i: number): number => TOWER_X + (i - 1) * LOCK_DX;
export const LOCKS: ActorSpec[] = RIVAL_IDS.map((r, i): ActorSpec => ({ id: `lock_${r}`, texture: `prop.lock.${r}`, x: lockX(i), y: LOCK_Y, depth: -1.5 }));

export const NEST_X = 292;
export const FLO_Y = GROUND_Y + 1;
export const FLO_IN_NEST: ActorSpec[] = [
  { id: 'flo', texture: 'char.flo', anim: 'flo_idle', x: NEST_X, y: FLO_Y, flip: true, depth: 1 },
  { id: 'nest', texture: 'prop.nest', x: NEST_X, y: GROUND_Y + 1, depth: 2 },
];
