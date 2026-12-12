# Recipes: Extending

The usual additions, step by step; how the parts work is in docs/stack.md. The types, `npm run check` and the play-tests (docs/stack.md, section Testing) catch most of what a step forgets.

## Level
1. Write its blocks in `src/track/<biome>.ts`: an optional intro block and a list. The format is explained at the top of `meadow.ts`.
2. Add an entry to `LEVELS` (`src/levels.ts`); its type, `LevelDef`, says what it needs.
3. Add a step to its chapter in `CHAPTERS` (`src/story/flow.ts`), usually after a cutscene that introduces the level.

The development sidebar and the play-tests reach a level through its step, and the bot only knows the moves and enemies that exist today.

## Block
Add a `Block` with a `tier` to the level's list, following docs/levels.md, section Blocks. The format and how far the bird reaches are explained at the top of `src/track/meadow.ts`. `npm run check:blocks` checks the rest and says what's wrong.

## Block Symbol
1. Add its rule to `SYMBOLS` (`src/track/symbols.ts`); its type, `SymbolRule`, says what a rule can hold.
2. Give it something that places it: the rule's `pickup`, an enemy in `ENEMY_SYMBOLS` (`src/entities/Enemies.ts`), or a case in `Track.placeSymbols()`. The typecheck fails until one of them does.
3. If it brings something new to a level, add its line to docs/levels.md.

## Enemy
1. Write a class in `src/entities/enemies/` that extends `Enemy`, with its hitbox, `hp`, `weakTo` and its scripted path in `move(dt, arena)`. Something it throws is an enemy too, added with `arena.add()`, like the Rogue's knife. `Enemy` has optional hooks for carrying the level's item, taking an attack and its defeat.
2. If the bird should slide under it, let it pass over a sliding bird's box with a gap (`swoopY(boxH, gap)`) that its sprite also clears (`SLIDE_HEADROOM`).
3. For variants of one behavior, use a kind table with a subclass each, like the Kaktu's.
4. Give it a symbol (section Block Symbol), and draw its art: a sheet `enemy.<name>` and its animations (section Art).
5. If it needs a new trick, teach it to the play-test bot (`autopilot` in `src/dev/playtest.ts`).

## Boss
Add a `BossSpec` to the level's `bosses`; the bosses are fought one after another.
- **New Rival:** Add an entry to `RIVALS` (`src/rivals.ts`) and its plumage to `PLUMAGE` (`tools/art/palette.ts`), then run `npm run bake:art`. Its sheet, portrait, animations and speaking character follow from the list.
- **Moves:** Write a class that extends `Boss.ts`, like `Gray.ts`, `Teal.ts` and `Lime.ts`, and pick it by rival in `makeBoss` (`src/entities/enemies/bosses.ts`).
- **Sounds & Effects:** Emit them as events, and play them in `bossFeedback` (`src/entities/feedback.ts`).
- **Workbench & Bot:** List its moves in `BOSS_MOVES` (`workbench/foes.ts`), and teach them to the play-test bot.

## Biome
1. Put its PNGs in `public/assets/world/<id>/` and list them in the manifest as `world.<id>.<name>`.
2. Add an entry to `BIOMES` (`src/world/biomes.ts`); its type, `Biome`, says which pieces it needs.
3. Use it as a level's `biome` or a cutscene's `stage`.

## Item
1. Draw a PNG in `public/assets/items/`, list it in the manifest as `item.<name>`, and add an entry to `ITEMS` (`src/items.ts`) with the words the HUD shows for it (`item.<name>.one` and `.many`). A set of pieces collected in order, like the keys, lists one image per piece.
2. Decide where it comes from: `carried` by some of the level's enemies (`goal.oneIn`), or placed by a block symbol's `pickup`, optionally growing on a `plant` like the berry's bush.
3. Make it a level's `goal.item`, and give the player a reason for it in the cutscene before.

## Cutscene
1. Write a script in `src/story/cutscenes/`: a stage, actors and beats, with shared pieces in `beats.ts`. To look at a moment, run `playtest.cutscene(id, stop)` and take a screenshot.
2. Register it in `CUTSCENES` (`cutscenes/index.ts`), and add a step to its chapter in `CHAPTERS`.
3. For a new character, add it to `src/story/characters.ts` with a portrait. If its head isn't at the sprite's top center, or two share a sprite like JJ on the bird, add it to `HEADS`.
4. For a new kind of beat, extend the `Beat` union and `Cutscene.play()`. If it says lines, add them to `saysOf()` too, so `npm run check` fits them in their bubbles and finds their speakers.

## Song Level
1. Add an entry to `SONGS` (`src/songs.ts`); its type, `SongDef`, says what it needs, and `TuneDef.tune` how to write the tune.
2. Add its name, `level.<id>`, to `src/texts/en.ts` and `de.ts` (section Texts & Languages).
3. Add a step to its chapter in `CHAPTERS` (`src/story/flow.ts`).

`npm run check` reads its bars and checks that its sneezes come in rests. The play-tests' song checks play the song `home` only (`src/dev/playtest.ts`).

## Chapter
1. Add a list to `CHAPTERS` (`src/story/flow.ts`): its cutscenes and levels, in order. It gets its own place in the save.
2. Give it a banner on the title (`src/scenes/Title.ts`), an `EventBanner` (`src/ui/EventBanner.ts`) like the Christmas one, with its texts in `src/texts/en.ts` and art of its own in place of the tree and the bauble.

## Move
A move touches several places, with no single table:
- **Button:** Add it to `Verbs`, `ButtonId` and `TOUCH` (`src/constants.ts`), its keys to `BINDINGS` with their name `key.<id>`, and draw its icon `ui.icon_<id>` in `tools/art/buttons.ts`. The attack button's icon follows the swing (`iconOf` in `src/ui/touch.ts`).
- **Action:** Make it do its thing in `Player.step()`, with its own tuning constants.
- **Levels:** Unlock it in the levels' `verbs`, and introduce it with `teach`.
- **Hits:** If it hits things, give it an `Attack` and a hitbox (`Enemies.strikes`).
- **HUD:** Add its row in `HUD.moves()` and its start-screen line (`hud.help.<id>`).
- **Feedback:** Give it sound and effects in `birdFeedback` (`src/entities/feedback.ts`).

## Art
The art is baked from the generators in `tools/art/`; `bake:art`'s options are at the top of `bake.ts`. A change goes in rounds:
1. **Drafts:** Make about three variants in `workbench/drafts/<set>/<its path under public/assets>`, with a scratch generator, or with `npm run bake:art -- --out workbench/drafts/<set> <path>` after changing a generator.
2. **Look:** Look at them on the workbench and close up: `npm run art:sheet -- <files>` writes them scaled up side by side to `tmp/sheet.png` (`path#n` for a sheet's frame n, `--row` for a new row). Where it matters, look at them in context too. An effect made in code gets a workbench view instead (`VIEWS` in `workbench/panel.ts`).
3. **Pick:** Pick one, then make variants of the favorite until one is right.
4. **Build It In:** Let its generator replace the old one, run `npm run bake:art -- --force <path>`, and check that `npm run art:same -- <set>` says "same" for every file. Then look at it in the game and update docs/assets.md.

- **By Hand:** Draw it as a draft, then copy it over the file in `public/assets/` at the same size and layout. Drop its generator, or never `--force` it.
- **New Image:** Add the PNG and a manifest entry, named `<group>.<name>` after its folder; `npm run check:assets` says what's missing.
- **Page Pictures:** `tools/art/page.ts` makes them from the bird, the feather, the Meadow and the texts `loading` and `asleep.*`. After changing any of those, run `npm run bake:art -- --force page`.

## Texts & Languages
In a speech bubble, words between `~`s are struck through, and a translation marks its own.
- **New Text:** Add a key to `src/texts/en.ts` in its group and `'TODO'` to `de.ts`, then use the key: `t('pause.title')` in code, the key itself in data (`{ say: 'jj', text: 'intro.boyfriend' }`). Give each key a whole phrase, so a translation can order it its own way, and write keys out in full (no `` `level.${id}` ``), since the check looks for them.
- **Line During a Level:** Add its key and speaker to `RUN_LINES` (`src/story/characters.ts`), so the HUD knows who says it and the check measures it against its bubble. Then emit `LevelEvent.Say` with where it comes from, or `'top'` to dock the bubble there when its speaker is gone in a moment. `portraits` in the level's entry swaps a speaker's portrait.
- **Translating:** Use the workbench's Texts view, or edit by hand: `npm run check:texts -- --missing de` lists the TODOs. Keep the `{placeholders}` and the pixel font's characters. A spoken line fits its bubble in 2 lines, so shorten a longer one, or split it into two `say` beats.
- **New Language:** Add a file like de.ts and an entry in `LANGUAGES` and `TEXTS` (`src/language.ts`), and maybe letters for the font (`src/ui/font.ts`). Set `ready: true` once it's complete; from then on `check:texts` allows no TODOs in it.

## Credits
Credit third-party art, music or a runtime dependency in all three places: `src/credits.ts` (the Credits scene, whose font has no copyright sign or &), `public/licenses.txt` (shipped as is) and docs/assets.md, section Credits.

## Music & Sound
Music comes as audio files, or as a tune for the synthesizer, while the sound effects are code.
- **Music:** Add `public/assets/music/<track>.ogg` and an `.mp3`, normalized to -16 LUFS, with a key in `MUSIC`, and use it as a level's or a cutscene's `music`. To level a track, `ffmpeg -i in.ogg -af loudnorm=print_format=json -f null -` gives its loudness (`input_i`), and the gain is -16 minus that. Apply it with `-af volume=<gain>dB`, and encode with `-c:a libvorbis -b:a 96k` and `-c:a libmp3lame -b:a 96k`.
- **Tune:** Add it to `TUNES` (`src/songs.ts`) in a song's notation, with any new chord in `CHORDS`, and give it a key in `MUSIC` with its name for the track. `npm run check` reads its bars. A traditional tune needs no credit.
- **Sound Effects:** Add an entry to `TONES` (`src/audio/sfx.ts`), played by `sfx.<name>()`; cutscenes can play the ones without arguments. List it in `SOUND_GROUPS` (`workbench/sounds.ts`) for the workbench.

## Tuning
The values are in `src/constants.ts` and in each enemy's file. After changing physics, run `npm run check:blocks` to re-check the reach of the placed items (the reach rules at the top of `meadow.ts` may need updating), and `playtest.levels()` to see whether every level still clears.
