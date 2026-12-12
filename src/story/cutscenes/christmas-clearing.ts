import type { CutsceneDef } from '../cutscene';
import { catTree, levelCard } from './beats';

const PAIR_X = 150, TREE_X = 276;

export const christmasClearing: CutsceneDef = {
  stage: 'snow',
  music: 'christmas',
  portraits: { flo: 'portrait.flo_xmas' },
  actors: [
    ...catTree(TREE_X),
    { id: 'rider', texture: 'char.bird_pair_hat', anim: 'pair_hat_run', x: -30 },
  ],
  beats: [
    { move: 'rider', x: PAIR_X, ms: 1600, anim: 'pair_hat_run', then: 'pair_hat_idle', ease: 'Quad.out' },
    { emote: 'rider', icon: 'exclaim', who: 'jj' },
    { say: 'jj', text: 'christmas-clearing.there', at: 'rider' },
    { say: 'flo', text: 'christmas-clearing.bite', at: 'rider' },
    { say: 'jj', text: 'christmas-clearing.teeth', at: 'rider' },
    { emote: 'cat', icon: 'dots' },
    { say: 'flo', text: 'christmas-clearing.asleep', at: 'rider' },
    { say: 'jj', text: 'christmas-clearing.plan', at: 'rider' },
    { say: 'flo', text: 'christmas-clearing.push', at: 'rider' },
    levelCard('home'),
  ],
};
