import { napping, showAsleep } from './asleep';
import { sayHello } from './hello';

// Small on purpose: index.html shows nothing until this has picked the loading screen or the asleep one.
const naps = napping();
const game = import('./game');                            // fetched while Bobo is poked awake
if (naps) showAsleep(audio => start(game, audio));
else start(game);
if (!import.meta.env.DEV) sayHello(naps);

function start(game: Promise<typeof import('./game')>, audio?: AudioContext): void {
  document.getElementById('loading')!.hidden = false;
  void game.then(g => g.start(audio));
}
