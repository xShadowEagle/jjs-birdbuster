# Levels

Each level is an endless track of hand-made **blocks** for its biome: a fixed intro block, then the rest tier by tier, each tier shuffled, and then all of them mixed, every block once before any repeats. A level clears when its goal is reached, a count of its own item. Difficulty ramps by combining earlier obstacles.

| # | Biome                 | Teaches                  | New Obstacles               | Enemies                        | Hearts | Goal                                         |
|---|-----------------------|--------------------------|-----------------------------|--------------------------------|--------|----------------------------------------------|
| 1 | Meadow                | Jump, double jump, glide | One-way platforms; feathers | None                           | None   | 20 feathers                                  |
| 2 | Woods                 | Slide                    | Low branches                | Rogues                         | 3      | 10 berries; 1 bush in 3 bears one            |
| 3 | Swamp                 | Peck                     | Pits                        | Kaktus; Rogues                 | 3      | 10 fireflies, every second Kaktu carries one |
| 4 | Jungle                | Cleave                   | Webs, pits                  | Archids; big Kaktus, Rogues    | 3      | 10 coconuts, every second Archid carries one |
| 5 | Tower                 | Sword dash               | Walls, pits, low halls      | Fae; Rogues, Kaktus, an Archid | 3      | 3 keys, one Fae in 4 carries one             |
| - | The Nest (boss stage) | -                        | -                           | The three rival birds          | 3      | None: beating the last clears it             |

The numbers are in `LEVELS` (`src/levels.ts`), the enemies in `src/entities/enemies/`, and their symbols' rules in `SYMBOLS`.

## Blocks
Blocks are ASCII in `src/track/<biome>.ts`; to add one, follow docs/recipes.md, section Block. Each level has an intro block and 9 to 17 more (the Tower the most), and the boss stage a plain floor (`NEST`).
- **Flat Ends:** Every block starts and ends on flat ground, so any block can follow any other.
- **Tiers:** The track plays all of a level's tier 1 blocks, shuffled, then its tier 2, then its tier 3, then everything mixed. So a short level ramps up without repeating its easy blocks, and its goal should come up around the last tier: tune a level's item count against that. A level's enemy comes in its base form in tier 1 and its variants from tier 2 on; earlier levels' enemies are mixed in.
- **Pits:** A glide carries far (a jump and glide cover about 16 tiles), so no open pit can need the dash. A dash pit has a low overhang over it (`~` in row 3, from 3 columns before it), so no jump gets over it, only a dash from the edge (`MAX_PIT.low`).
- **Dash Spacing:** The dash's cooldown carries over into the next block, so walls, Fae and dash pits stay 12+ columns from a block's ends. A Fae floats toward the bird, so the dash needs more room before one: 31 columns after a wall or a dash pit, not 24. That's why Fae sit 19+ columns into their blocks (check-blocks counts `approach`).
- **Hints:** A run's first web and first wall get a hint: a blinking icon of the move that breaks it, on it, a little above the bird's head height (`Level.hintFirst`).

## Boss Stage (The Nest)
The three rivals come one after another (`BossFight`), each a `Boss` (`src/entities/enemies/Boss.ts`) twice the bird's size. A boss hovers ahead, blinks white, then swoops at head height, so the bird slides under it, and each has moves of its own on top. Beaten, a boss tumbles off, and once the last one has, the stage is cleared; there's no goal item, and the boss bar shows the progress.
- **Grey** (`Grey.ts`): Movement. Grey is open to a hit only while stuck after a pound.
- **Teal** (`Teal.ts`): Attacks. Only her own feathers, cleaved back, hurt her, and her volleys ramp with the hits she takes (`VOLLEYS`).
- **Lime** (`Lime.ts`): The dash, in three parts, which the development sidebar can start each of (Lime-P1, -P2, -P3). P2 hands the bird the rainbow powers (`Rainbow`), and in P3 only those hurt her.
- **Touch Hint:** Until a boss is first hurt, the touch button that answers it wears a blinking gold ring while the boss is open (`Boss.openTo`): attack while Grey is stuck and while Teal throws a volley (until its last feather is down), and dash while Lime charges in P1. There's no ring on a keyboard, and a restart shows it again.
