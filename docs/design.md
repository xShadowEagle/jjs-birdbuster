# Design

## Pitch
A sidescrolling autorunner: the bird runs at one constant speed, and the player only times moves. Each biome teaches one new move and one new obstacle (docs/levels.md). The Christmas chapter plays differently: on its sled the speed is what the player builds up, with a lead to catch instead of hearts, and its second level is a song.

## Feel
The game should be easy to pick up and fair when it gets hard.
- **Timing:** The bird is always running and never slows, so timing is the whole skill.
- **Buttons:** Big buttons on the screen, one thumb per side; a jump-only level makes the whole screen the jump button.
- **Forgiving Jumps:** Coyote time, jump buffering, variable jump height, and holding to glide.
- **Platforms:** They're one-way: the bird jumps up through them and never gets stuck against one.
- **Level 1:** It can't be failed, with no pits and no enemies. It's for learning the rhythm.
- **Hearts:** Where there's danger, there are 3 hearts. A hit or a fall costs one, with a short blink, and losing the last restarts the stage. There are no high scores; a clear shows its time.

## Moves
Each move has one obstacle only it solves, so the levels teach by layout, not text.

| Move                        | Input                        | Solves                                              |
|-----------------------------|------------------------------|-----------------------------------------------------|
| Run                         | Automatic, constant          | -                                                   |
| Jump                        | Jump                         | Reaching feathers, platforms                        |
| Double jump                 | Jump again in the air        | High feathers, a mistimed jump                      |
| Glide                       | Hold jump in the air         | Feather lines, long drops                           |
| Slide                       | Slide (hold to stay low)     | The Rogue's lunge and knife, low branches           |
| Peck                        | Attack                       | The Kaktu                                           |
| Cleave (the peck, upgraded) | Attack                       | The Archid's thread (out of the peck's reach), webs |
| Sword dash                  | Dash (2 s cooldown)          | Breakable walls, long gaps, the blinking Fae        |
| Rainbow cleave and dash     | Attack or dash while charged | Lime, whom nothing else hurts by then               |

## Tone
Light and cheeky. Flo, the boyfriend, is cheerfully useless, and the villains are three rival birds who are sure his bald head is an egg.
