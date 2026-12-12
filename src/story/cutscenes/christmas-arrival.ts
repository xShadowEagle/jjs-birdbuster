import { GROUND_Y } from '../../constants';
import type { CutsceneDef } from '../cutscene';
import { bareFir, forest, hatted, levelCard } from './beats';

const PAIR_X = 92, FIR_X = 250, GRAY_X = 200, TEAL_X = 302, LIME_X = 344;
/** the cat's paw prints, from the tree off to the right */
const PRINTS_X = 352;

export const christmasArrival: CutsceneDef = {
  stage: 'snow',
  music: 'christmas',
  portraits: { flo: 'portrait.flo_xmas' },
  unskippable: true,
  actors: [
    ...forest(),
    bareFir(FIR_X),
    { id: 'prints', texture: 'prop.paw_prints', x: PRINTS_X, y: GROUND_Y + 3, depth: -0.9 },
    hatted('gray', GRAY_X, true),
    hatted('teal', TEAL_X, true),
    hatted('lime', LIME_X, true),
    { id: 'rider', texture: 'char.bird_pair_xmas', anim: 'pair_xmas_run', x: -30 },
  ],
  beats: [
    { move: 'rider', x: PAIR_X, ms: 1600, anim: 'pair_xmas_run', then: 'pair_xmas_idle', ease: 'Quad.out' },
    { wait: 300 },
    { say: 'jj', text: 'christmas-arrival.hi', at: 'rider' },
    { emote: 'gray', icon: 'dots' },
    { say: 'gray', text: 'christmas-arrival.stolen' },
    { say: 'teal', text: 'christmas-arrival.bare' },
    { say: 'lime', text: 'christmas-arrival.ruined' },
    { wait: 500 },
    { sound: 'jingle' },
    { wait: 500 },
    { emote: 'rider', icon: 'exclaim', who: 'jj' },
    { wait: 400 },
    { say: 'jj', text: 'christmas-arrival.jingle', at: 'rider' },
    { say: 'flo', text: 'christmas-arrival.prints', at: 'rider' },
    {
      tracks: {
        cat: { say: 'flo', text: 'christmas-arrival.cat', at: 'rider' },
        rabbit: { say: 'lime', text: 'christmas-arrival.rabbit' },
        bird: { say: 'gray', text: 'christmas-arrival.pacing' },
      },
    },
    { say: 'jj', text: 'christmas-arrival.after', at: 'rider' },
    { say: 'teal', text: 'christmas-arrival.hat' },
    { sound: 'pop' },
    { play: 'rider', anim: 'pair_hat_idle' },
    { sound: 'gift' },
    { obtained: 'christmas-arrival.hat.name', icon: 'ui.santa_hat' },
    { emote: 'rider', icon: 'heart', who: 'bird' },
    { say: 'bird', text: 'christmas-arrival.cozy', at: 'rider' },
    { say: 'lime', text: 'christmas-arrival.sled' },
    { sound: 'gift' },
    { obtained: 'christmas-arrival.sled.name', icon: 'prop.sled' },
    levelCard('chase'),
    { move: 'rider', x: 470, ms: 1700, anim: 'pair_hat_run', ease: 'Quad.in' },
  ],
};
