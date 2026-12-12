# Assets

What art and sound the game has, and where it comes from. Every image is a PNG in `public/assets/`, listed in `src/assets/manifest.ts`. The biome backdrops, some tiles and props, and the music come from CC0 packs (section Credits); the rest is ours, painted by the generators in `tools/art/` (docs/recipes.md, section Art).

## Sprites
| Sprites                                           | Generator (`tools/art/`) |
|---------------------------------------------------|--------------------------|
| The bird and its riders, the rivals, the bosses   | `bird.ts`                |
| The cast on foot                                  | `cast.ts`                |
| Portraits                                         | `bird.ts`, `cast.ts`     |
| The enemies and what they throw or carry          | `enemies.ts`             |
| Props and emotes                                  | `props.ts`, `cattree.ts` |
| The footprint puzzle                              | `puzzle.ts`              |
| Items, effects, hearts and the rest of the UI     | `sprites.ts`             |
| The touch buttons' icons                          | `buttons.ts`             |
| The biomes' own pieces, the bosses' floor effects | `biomes.ts`              |
| The page's pictures                               | `page.ts`                |

- **Bosses:** They are the rivals drawn at twice the size (80x80, with a 1 px outline like everything else), not their 40 px sheets doubled: the generator's shapes are in 40 px units and render at any size.
- **Slide Frames:** The bird's slide frames stay under `SLIDE_HEADROOM`, or baking fails.
- **Christmas Clothes:** The bird, the pair and the rivals have sheets with a Santa hat (`_hat`), and Flo's in his Christmas sweater end in `_xmas`. On `char.bird_sled` the hat is drawn in.
- **The Chase:** The snowman's top hat is an image of its own, so it can fly off. The running cat's frames are wider than its others, to make room for the tail.
- **The Footprint Puzzle:** Where the prints are comes from `src/puzzle.ts`. What lies on the snow has its shadow drawn in, so it's never turned.
- **The Cat Tree:** Its boards are as high as `CAT_TREE_STEPS` says, where Flo climbs: change both together.
- **The Song:** The notes' and the rings' frames are in the order of `NOTE` and `RING` (`src/ui/NoteLanes.ts`).

## Biomes
| Biome  | Backdrop Layers (Far to Near)          | Ground               | Plank             | Decor                                  |
|--------|----------------------------------------|----------------------|-------------------|----------------------------------------|
| Meadow | Sunny Land Woods                       | Ours                 | Ours              | Ours                                   |
| Woods  | Sunny Land Forest                      | Forest tileset       | Forest tileset    | Forest props                           |
| Swamp  | Forest of Illusion                     | Ours                 | Ours              | Ours                                   |
| Jungle | Tall Forest                            | Ours                 | Ours              | Ours                                   |
| Tower  | Fort of Illusion                       | Ours                 | Ours              | Ours, the banner from the Fort's props |
| Nest   | The Tower's, moved down, under our sky | The Tower's          | The Tower's       | The Tower's                            |
| Sunset | The Meadow's recolored, under our sky  | The Meadow's, dimmed | The Meadow's      | The Meadow's                           |
| Snow   | The Woods' recolored, under our sky    | The Woods', snowy    | The Woods', snowy | Ours: firs, mounds, presents           |

The packs' layers are used as shipped, except the Nest's, the sunset's and the snow's (`biomes.ts`). The snow's flat tops are cleared, so a screen taller than the game shows our night sky above them. Our grounds are 64 px wide and tile seamlessly, and the Swamp's and the Jungle's overhang the walkable line. Our pieces use palettes sampled from the matching pack, in `biomes.ts`.

## Audio
The sound effects are synthesized in `src/audio/sfx.ts`, so only the music comes as files, except Deck the Halls, which the synthesizer plays (`TUNES`). Each track is `music/<track>.ogg` plus an `.mp3` for Safari, at about 96 kbps. The tracks are `MUSIC` in the manifest, and which one plays where is in `src/story/music.ts`.

## Credits
From Ansimuz's (Luis Zuno) pixel-art packs, all CC0 (public domain; credit not required, given gladly), at ansimuz.itch.io:
- **Sunny Land Woods:** The Meadow's backdrop.
- **Sunny Land Forest:** The Woods' backdrop, ground, plank and decor.
- **Forest of Illusion:** The Swamp's backdrop.
- **Tall Forest:** The Jungle's backdrop.
- **Fort of Illusion:** The Tower's backdrop and banner, and the pieces of its gate in the cutscenes (`gate.png`, `doorway.png`).
- **SunnyLand Music:** The music, re-encoded with dash-case names (12 of the pack's 17 tracks).

Everything else is ours. The game is built with Phaser (MIT license, in `licenses.txt`), with what it bundles: eventemitter3, Matter.js, psrdnoise and parts by RoboWhale and CodeAndWeb, all MIT, Earcut (ISC) and Simplify.js (BSD 2-clause), each with its notice there.
