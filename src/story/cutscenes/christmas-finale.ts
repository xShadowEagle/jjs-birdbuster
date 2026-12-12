import { CAT_TREE_TOP, GROUND_Y } from '../../constants';
import type { CutsceneDef } from '../cutscene';
import { bareFir, catTree, forest, hatted } from './beats';

const LIME_X = 96, GRAY_X = 136, TEAL_X = 176;
/** their bare fir, behind them: the cat tree takes its place */
const FIR_X = 136;
/** Flo pushes the cat tree in from the right: the way home went left */
const TREE_X = 252, FLO_X = 294, RIDER_X = 344, FROM_X = 470;
const IN_MS = 2400;
/** the middle of the gem on the sitting cat's forehead */
const GEM = { x: TREE_X + 4.5, y: GROUND_Y - CAT_TREE_TOP - 14.5 };

export const christmasFinale: CutsceneDef = {
  stage: 'snow',
  portraits: { flo: 'portrait.flo_xmas' },
  music: 'christmas',
  actors: [
    ...forest(),
    bareFir(FIR_X),
    hatted('lime', LIME_X),
    hatted('gray', GRAY_X),
    hatted('teal', TEAL_X),
    ...catTree(FROM_X),
    // an actor's y is its bottom; the glow behind the tree too
    { id: 'glow', texture: 'fx.gem_glow', anim: 'gem_glow', x: GEM.x, y: GEM.y + 2 + 24.5, depth: -0.1, hidden: true },
    { id: 'glint', texture: 'fx.gem_glint', anim: 'gem_glint', x: GEM.x, y: GEM.y + 4.5, depth: 1.1, hidden: true },
    { id: 'flo', texture: 'char.flo_xmas', anim: 'flo_xmas_push', x: FROM_X + FLO_X - TREE_X, flip: true },
    { id: 'rider', texture: 'char.bird_hat', anim: 'hat_run', x: FROM_X + RIDER_X - TREE_X, flip: true },
  ],
  beats: [
    { move: 'tree', x: TREE_X, ms: IN_MS, ease: 'Quad.out', async: true },
    { move: 'cat', x: TREE_X, ms: IN_MS, ease: 'Quad.out', async: true },
    { move: 'flo', x: FLO_X, ms: IN_MS, ease: 'Quad.out', then: 'flo_xmas_idle', async: true },
    { move: 'rider', x: RIDER_X, ms: IN_MS, ease: 'Quad.out', then: 'hat_idle' },
    { emote: 'gray', icon: 'exclaim' },
    { say: 'gray', text: 'christmas-finale.baubles' },
    { wait: 300 },
    { play: 'cat', anim: 'cat_sit' },
    { emote: 'cat', icon: 'question' },
    { say: 'cat', text: 'christmas-finale.cat' },
    { say: 'jj', text: 'christmas-finale.share', at: 'rider' },
    { say: 'cat', text: 'christmas-finale.deal' },
    { sound: 'gift' },
    { play: 'tree', anim: 'cat_tree_lit' },
    { wait: 600 },
    { say: 'teal', text: 'christmas-finale.star' },
    { emote: 'cat', icon: 'heart' },
    { wait: 1100 },
    { sound: 'ting' },
    { show: 'glow' },
    { show: 'glint' },
    { wait: 900 },
    { say: 'lime', text: 'christmas-finale.tears' },
    { say: 'flo', text: 'christmas-finale.pushed' },
    { say: 'bird', text: 'christmas-finale.kweh', at: 'rider' },
    { sound: 'clear' },
    { confetti: 6000 },
    // in the sky, over the cat
    { caption: 'christmas-finale.merry', sub: 'christmas-finale.to', ms: 2600, y: 38 },
    { wait: 1200 },
  ],
};
