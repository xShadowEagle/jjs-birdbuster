# Stack

How the game is put together. To add things, follow docs/recipes.md.

## Map
```
src/
  main.ts        The entry, kept small: it shows the asleep screen or the loading screen
  game.ts        start(): Phaser and the whole game, a chunk of its own that main.ts loads at once
  config.ts      The game's configuration, shared with the workbench
  constants.ts   Tuning values, sizes, the draw order and the tables the art shares
  events.ts      The events from the Level to the HUD
  rivals.ts      The rival birds: their sheets, portraits, animations and characters follow from it
  songs.ts       The song levels and the synthesizer's tunes: notes, chords and pace (sections Song, Audio)
  texts/         Every text by key, a file per language
  assets/        The manifest and the typed key helpers
  scenes/        A file per scene
  entities/      The bird, the sled ride, the chase, items, enemies and bosses
  track/         The Track, the block symbols and a block file per biome
  story/         The flow, the characters and the cutscenes
  world/         Biomes, the backdrop, the ground, the downhill slope and falling snow
  ui/            The pixel font, labels, buttons, banners, the speech bubble, the pause menu, the song's note lanes and the touch buttons
  audio/         Settings, sound effects, music and the tunes' renderer
  dev/           Development builds only: the sidebar and the play-tests
public/assets/   Every PNG, a folder per key group; music/; page/ for the page's pictures
public/licenses.txt  The license texts, shipped as is
tools/           The checkers (section Testing), the Texts view's server end, and art/ with the art generators
workbench/       The workbench (workbench/README.md); drafts/ is git-ignored
docs/            The documents; writing.md says how they and the code's comments are written
vite.config.ts   The development server: its port, the texts endpoint and the workbench's address
.github/workflows/pages.yml  Builds a version tag that matches package.json and puts it on GitHub Pages
```

## Libraries & Tools
The game is built with Phaser 4, Vite and strict TypeScript: `tsc` only checks the types, and Vite strips them. Phaser is the one runtime dependency (docs/node.md). The build uses relative paths (`base: './'`), so it works under any path.
- **Tools:** They run on plain Node 22.18 or newer, which strips types. Each one loads `tools/resolve-ts.ts`, which lets it import src modules as written for Vite and refuses Phaser, so whatever the tools import from `src/` stays Phaser-free.

## Display
The game renders at 400x225 with `pixelArt` and `roundPixels`, in 16 px tiles above the ground line `GROUND_Y`. The camera follows the bird horizontally at `BIRD_SCREEN_X` (on a sled further left, the faster it goes), and anything more than `DROP_BEHIND` px past the screen's left edge is dropped.
- **Zoom:** `fitZoom` (`src/scale.ts`) gives a desktop a whole number of device pixels per game pixel, unless that wastes over 20% of the window. A touch screen is filled, unless a crisp fit loses at most 3%.
- **Held Wrong:** On a touch screen held the wrong way round, the rotate overlay (`src/orientation.ts`) swallows input, and what's playing pauses or freezes. On Android a tap asks for fullscreen and locks the orientation; iPhones can't lock.
- **Upright:** A song level plays at 225x400 (`setUpright`). The scene turns it back when it shuts down, but not for a retry. A screen taller than the game shows more sky.
- **Wide:** A `wide` level shows half as much again of the world, every pixel whole (`WIDE`). The world and the HUD are zoomed differently, so what doesn't scroll is placed by `Level.screen`, and the touch buttons have a camera of their own (`touchApart`).
- **Screen Lock:** `src/wake.ts` keeps the screen on while the story plays (https only), and lets go on the title or after three minutes without input.

## Page
Everything before the game is plain HTML and CSS in `index.html`, driven by `src/main.ts`, so it shows before Phaser has loaded.
- **Loading Screen:** It stays hidden until `main.ts` has checked whether Bobo naps, so it never flashes before the asleep screen. `Boot` fills its bar and removes it once the title is up.
- **Napping:** On a device's first visit Bobo naps, and `src/asleep.ts` counts pokes while the game's chunk loads. The fifth wakes him, starts the game and creates its AudioContext, so the title's music plays without another tap. The save remembers that he's awake, so it's once on every device.
- **Development:** The development build skips the nap, except at `/?asleep`; `npm run preview` naps like the real thing.
- **Head:** The page's head holds the icons, the link's preview and `noindex`, and its pictures are `PAGE_IMAGES`, baked by `tools/art/page.ts`. WhatsApp shows only the preview's middle square, so the title and Bobo stay inside it.

## Scenes & Story
`Boot` loads the images, the font and the animations. Then comes `Title`, with `Language` before it on a device's first visit. The title starts a chapter, and every chapter ends back on the title.
- **Title:** Its big button continues the birthday story, or starts it when there's nothing to continue. The language button (top right) goes to `Language` and back. The credits button (bottom right) comes once the story has been played through, and the Christmas banner (bottom left, `EventBanner`) once that chapter has steps.
- **Chapters:** The story comes in chapters, `CHAPTERS` (`src/story/flow.ts`), each a list of cutscenes, levels and song levels. Their steps are numbered in one row, `FLOW`. A flow scene gets `{ step }` in `init()` and calls `playNext(this, step)` when it's done, which goes on to the next step, or back to the title at its chapter's end.
- **Places:** Each chapter keeps its own step in the save, so a reload goes on from there, and `playChapter()` starts a chapter at it. The step is forgotten when the chapter starts over or ends.
- **Cutscenes:** A cutscene is data (`src/story/cutscene.ts`), played by the `Cutscene` scene. A speech bubble sits above its speaker, clear of emotes, and `HEADS` says where a head is when it isn't the sprite's top center.
- **Footprint Puzzle:** A `tracks` beat opens it (`TracksPuzzle`). Brushing the snow off uncovers three tracks, and one can be picked once `FOUND` of its prints show. Each pick gets its remark from the script, and only the cat's goes on.
- **Credits:** They roll by themselves, and holding a press rolls them `HELD_SPEED` times as fast. The skip button comes once the whole cast is on screen, or at once when the title opened them.
- **HUD:** A level runs with the HUD scene on top. The Level talks to it through `emitLevel()` (`src/events.ts`), and the HUD answers through `pauseRun()`, `resumeRun()` and `quitToTitle()`. A level pauses on the HUD's button, P or Esc, a hidden tab, a lost focus and the rotate overlay, and the press that resumes is swallowed.

## Level, Frame by Frame
`Level.update()` does this, in order:
1. `Controls` turns keys, touches or the bot's `driver` into presses.
2. The phase: `ready` waits for a press, which doesn't also jump; `cleared` and `failed` wait for one after `RETRY_DELAY`.
3. `Player.step()` moves the bird. Its timers and the rainbow shots go by `Level.clock`, the time physics has run, which stops while paused and slows with the slow motion; the waits between bosses use real time.
4. `camLeft` is where the camera will be this frame. By it the boss fight, the Track (it builds a screen ahead and drops what's behind), the chased cat, the falling items and the backdrop move on.
5. While the bird is alive and the level isn't over, it collects items, its attacks hit enemies through `Enemies.strikes`, and the enemies move. A sled bounces off heads and smashes before that, so neither is a crash.
6. Touching an enemy or a hazard calls `hurt()`, and falling below the screen calls `fall()`, which puts the bird back past the pit. Each costs a heart, or adds to a chase's lead, and the last heart fails the stage.

Then, in POST_UPDATE, the bird's view is placed, and after it what goes with it, such as a sled's words and its burst's outline.

## The Bird
`Player` is an invisible physics sprite plus a `view` sprite placed after each physics step. Effects go on the view, since Arcade resizes a body with its sprite.
- In `update()`, `player.x` and `cam.scrollX` are a frame behind: Phaser moves the sprite after it, and the camera follows while drawing. Whatever keeps pace with the camera goes by `Player.steppedX`, or it shakes when frames take uneven numbers of steps.
- There is no horizontal drag, since Arcade's drag slows even a velocity set every frame, so `Player.speed` is the real speed. `BIRD_BOX` is the hitbox, shared with the block checker.
- **Sled:** `Player` has what the bird's body does on a sled: its speed, its jump, boosts and crashes. `SledRide` (`src/entities/SledRide.ts`) has what's around it: the flow meter, bursts, ramps and the bounces off snowmen. A ramp is a harmless enemy, and `rideUp()` keeps the bird's feet on its face.
- **Chase:** `Chase` (`src/entities/Chase.ts`) has the jingle's lead, its rings and the cat ahead. It says when it's caught or gone, and the Level clears or fails.
- **Downhill:** A sled level's slope is only the look, and the physics stay flat (`Hillside`, `src/world/downhill.ts`). A shader slopes the scenery's layers, and everything else is moved down only while it's drawn. The play-tests' steps don't draw, so between them far things still sit lower.
- **Attacks:** A swing (`SWINGS`: the peck, or the cleave where the level has it) is a hitbox in front of the head for a moment, and the dash (`DASH`) can't be hurt and hits with its body. Each attack gets a number from `nextAttackId()`, so an enemy is hit once per attack.

## Track, Enemies, Items
A level (`LEVELS`) is an intro block, then its blocks tier by tier (docs/levels.md). The Track turns each block's ASCII into ground, pits, planks, items, decor and enemies, by the rules in `SYMBOLS` (`src/track/symbols.ts`, kept Phaser-free for the checker). A symbol the Track doesn't handle doesn't compile.
- **Enemies:** They are sprites on scripted paths with a hitbox but no physics body, spawned by symbol (`ENEMY_SYMBOLS`) and stepped once they're near the screen. They move by the time physics stepped (`stepped`). Webs and walls (`Barrier`) are enemies too.
- **Bosses:** They follow the camera, so they're always stepped and never dropped. `Boss.ts` is the shared part, and Gray, Teal and Lime extend it. For Lime's last part the bird gets the rainbow powers (`Rainbow`): a charged button's attack becomes the rainbow's.
- **Feedback:** Bosses send their sounds and effects to the Level as events (`bossEvents.ts`), and `feedback.ts` plays them and the bird's, for the Level and the workbench alike.
- **Items:** `Pickups` places the items (`ITEMS`) that blocks hold and drops the ones enemies carry. A set of pieces, like the keys, always looks like the next missing piece. A boss stage has no goal item: `BossFight` reports its last boss beaten.

## Song
A song level (`SONGS` in `src/songs.ts`, played by the `Song` scene) is a note game, without the bird's physics, hearts or the HUD. Notes fall down two lanes (`NoteLanes`), and what goes wrong makes noise. At the wake mark Flo pets the cat (`Petting`).
- **Tune:** It's written bar by bar, and `chartOf` makes the notes from it: to the right lane when the tune goes up, to the left when it goes down. Notes of `HOLD_BEATS` or more are held.
- **Timing:** The song's clock (`now`) runs only while JJ sings. What's timed on the scene's clock, like the petting ring, is put off by a pause's length (`postpone()`).
- **Petting:** The cat wakes only when no stroke is good, and the song starts over. After the petting it goes back a beat, so it doesn't go on with a note already on its ring.
- **Sneeze:** Bobo sneezes on the beats `sneezes`, and that always ends in petting. Each has to lie in a rest, with his breaths before it, and `npm run check` makes sure.
- **Sound:** The notes are sound effects, so no music plays. `sfx.sing()` returns what cuts its note short.

## Input
There are four buttons: jump (hold it to glide), slide, attack and dash. All but jump are unlocked per level (`verbs`).
- **Keys:** `BINDINGS` (`src/controls.ts`) are read from key-down events, so a tap shorter than a frame counts. The scenes' own keys go through `onPress`.
- **Touch:** The `TOUCH` layout puts slide and attack on the left, jump and dash on the right. A touch goes to the nearest button on its half, and a half without buttons passes it on, so a jump-only level jumps anywhere. Taps on the black bars beside the game don't count, since Phaser reports them as outside the canvas.
- **Help Texts:** They never spell out the bindings, but ask `Controls.label(id)` and `pressTo(verb)`, and touch is always `isTouchScreen()`.
- **Buttons:** A button reacts only to a press that started on it (`onTap`), and the HUD's buttons keep their taps from the Level. Nothing starts on a gesture such as a swipe or a double tap, since its first tap has already jumped.
- **Development Sidebar:** `src/dev/sidebar.ts` opens with F2 or the key left of 1, or on a touch screen with `?dev` in the address. It starts any story step, boss or part of Lime's fight, and holds the cheats and the play-tests.

## Assets
Every image is a PNG in `public/assets/`, listed by key in `src/assets/manifest.ts`, and scene code wraps keys in `tex()` and `anim()`. The generators in `tools/art/` make the art (docs/assets.md); the pixel font and the sound effects are code.
- **Biomes:** A biome (`src/world/biomes.ts`) is a look: a sky, parallax layers, a ground, a plank and decor. `Backdrop` draws the sky and layers, and screens without a camera pan it with `Backdrop.pan()`. In a `snowy` one, flakes fall (`Snowfall`).
- **Dark Biomes:** A `dark` biome, the Swamp, gets a veil under the creatures, items and the bird, lifted a little by each goal item.
- **Ceiling:** A `ceiling`, the Tower's, runs along the top of its level, under the HUD. The Nest is the Tower's look without it.

## Texts
Every text is a key in `src/texts/en.ts`, with German in `de.ts`, and code shows it with `t(key, vars)` (`src/language.ts`). What shows before a language is picked uses `inEvery(key)`. To add texts or a language, follow docs/recipes.md, section Texts & Languages.
- **Label:** All text is a `Label` (`src/ui/text.ts`): the pixel font, one line each, on whole pixels, since a half-pixel position mangles the glyphs. Move one with `moveTo()` and tween it with `onUpdate: snapToPixels`; never use Phaser's `Text`.

## Audio
Music and sound effects both play through Phaser's sound manager, so mute, volume and the mobile audio unlock apply to both.
- **Music:** `playMusic` plays one looping track at a time, crossfaded across scenes. All tracks are fetched behind the title (about 10 MB), but a track is decoded only while it plays or is up next (`expectMusic`): all twelve decoded would take about 350 MB, too much for a phone.
- **Tunes:** A track in `TUNES` (`src/songs.ts`) has no files: the synthesizer plays it once into a buffer (`renderTune`), which then loops like any other. That takes about 3 s on a desktop computer, so `preloadMusic` makes the tunes at boot and keeps them. Without Web Audio they stay silent.
- **Sound Effects:** A small Web Audio synthesizer (`src/audio/sfx.ts`) plays each one as a list of tones (`TONES`), which the workbench can draw.
- **Settings:** `src/audio/settings.ts` keeps mute itself, since Phaser's `sound.mute` reads wrong while the AudioContext is suspended.

## Save
`src/save.ts` keeps the settings, each chapter's step (a level starts over), whether the story has been played through and whether Bobo was poked awake. It's guarded, so the game works without storage.

## Testing
`npm run check` runs `tsc`, then the checkers in `tools/`: the blocks' rules and the reach of placed items (simulated with the game's constants), the manifest against the files, the songs' bars, the texts against the code and the translations, bubble fit included, and each cutscene beat's actor.
- **Play-Tests:** `src/dev/playtest.ts` runs in development builds, from the sidebar or the console. It takes the game off the browser's frame loop, steps it at 60 fps as fast as it computes, and hands it back at the same story step. While it steps, `Date.now()` follows the stepped clock, since tweens run on it.
  - `playtest.levels()`: A bot (`autopilot`) clears every level and says what cost each heart.
  - `playtest.checks()`: It goes through a level's states, the song, every chapter, the title, a reload, and 20 restarts without anything piling up.
  - `playtest.cutscene(id, stop)` and `playtest.level(id, stop)`: They play up to a moment and hold it for a screenshot, until `playtest.release()`.
- **On a Phone:** `npm run dev` listens on the LAN, so open the address it prints. `npm run preview` does the same for the build.
