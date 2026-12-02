# Workbench

A development page, not part of the game build. It shows every image in the asset manifest next to its drafts, in the game's 400x225 frame over any biome; the enemies' and the bird's attacks; the sounds; and every text, to edit and translate.

## Usage

Start `npm run dev`, then open http://localhost:5273/workbench/, or use the *Workbench* link in the development sidebar.

## Drafts

A draft set is a folder in `workbench/drafts/` that mirrors `public/assets/`:

```
workbench/drafts/fluffy/characters/bird.png     A draft of public/assets/characters/bird.png
workbench/drafts/plain/characters/bird.png      Another set, shown side by side
workbench/drafts/big/characters/bird@48x48.png  Another frame size: the size in the name
workbench/drafts/new/enemies/owl@24x24.png      A new sheet, not yet in the manifest
```

Sheets keep the manifest's frame layout, so a draft plays the game's own animations. Saving a draft reloads the page, and the view is kept in the address. How to make drafts: docs/recipes.md, section Art.

## Views

The panel lists the keys each view uses. In the Enemies, Attacks and Asleep views, a version is a draft set whose drafts stand in for the game's images.

- **Scene:** An image's versions side by side, animated, on the ground; backdrops and grounds in place, one version at a time.
- **Sheet:** Each version's whole image, with sheets as numbered frames.
- **Breaks:** The web and the wall breaking.
- **Interface:** The touch buttons and the HUD's dash bar in each state.
- **Enemies:** An enemy or a boss and its attacks, aimed at the running bird.
- **Attacks:** The bird's moves, into the air or at a target, with the game's hits, effects and sounds.
- **Sounds:** Every sound effect, played and drawn as its tones over time.
- **Texts:** Every text in English and German, shown the way the game shows it. It saves only when opened on this computer (localhost), not over the network.
- **Asleep:** The page's asleep screen, fast asleep or napping (the game's page at `/?asleep` or `/?asleep=nap`), as a phone, a tablet or a computer shows it, since its size rules pick how big the art is. While Bobo naps, poke him with the mouse: the fifth poke wakes him and the game starts in the frame, and Space puts him back to sleep.

Keys: Up/Down Image (Enemy, Target, Sound, Text, Screen); Left/Right Biome; A Animation (Attack, Sleep); W the enemy's attack; Q/E Version; 1 to 4 Size; V View; Space Run (sounds: Play; asleep: Again).
