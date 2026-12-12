// Checks the asset manifest against public/assets.
// Run: npm run check:assets
import { existsSync, readFileSync } from 'node:fs';
import { pngSize } from './art/lib/png.ts';
import { filesUnder } from './files.ts';
import { ANIMS, IMAGES, MUSIC, PAGE_IMAGES, SHEETS } from '../src/assets/manifest.ts';
import { HELD_BEATS, SNEEZE_LEAD, SONGS, TUNES, chartOf } from '../src/songs.ts';

const DIR = 'public/assets/';
const errors: string[] = [];

const listed = new Set<string>();
const need = (file: string, what: string): boolean => {
  listed.add(file);
  if (existsSync(DIR + file)) return true;
  errors.push(`missing ${DIR}${file} (${what})`);
  return false;
};

for (const [key, file] of Object.entries(IMAGES)) need(file, `image '${key}'`);
const html = readFileSync('index.html', 'utf8'), readme = readFileSync('README.md', 'utf8');
for (const [key, file] of Object.entries(PAGE_IMAGES)) {
  need(file, `page image '${key}'`);
  if (file.startsWith('page/') && !html.includes(`/assets/${file}"`) && !readme.includes(`assets/${file}`)) errors.push(`neither index.html nor README.md names assets/${file} (page image '${key}')`);
}
const frames: Record<string, number> = {};
for (const [key, s] of Object.entries(SHEETS)) {
  if (!need(s.file, `sheet '${key}'`)) continue;
  const [w, h] = pngSize(readFileSync(DIR + s.file));
  if (w % s.w || h !== s.h) errors.push(`sheet '${key}' is ${w}x${h}, not whole ${s.w}x${s.h} frames in one row`);
  frames[key] = Math.floor(w / s.w);
}
for (const [key, a] of Object.entries(ANIMS)) {
  const bad = a.frames.filter(f => f >= (frames[a.sheet] ?? Infinity));
  if (bad.length) errors.push(`anim '${key}' uses frame ${bad.join(', ')} but '${a.sheet}' has ${frames[a.sheet]}`);
}
for (const track of new Set(Object.values(MUSIC))) {
  // the synth plays a tune: no files, but its bars must add up
  if (track in TUNES) { try { chartOf(TUNES[track as keyof typeof TUNES]); } catch (e) { errors.push(`tune '${track}': ${(e as Error).message}`); } continue; }
  for (const ext of ['ogg', 'mp3']) need(`music/${track}.${ext}`, `music '${track}'`);
}

// a song level's bars must add up too, and its sneezes come in rests
for (const [id, song] of Object.entries(SONGS)) {
  try {
    const { beats, notes } = chartOf(song);
    for (const at of song.sneezes) {
      const breath = at - (SNEEZE_LEAD * song.bpm) / 60, during = notes.find(n => n.at <= at && n.at + Math.min(n.beats, HELD_BEATS) > breath);
      if (at >= beats) errors.push(`song '${id}': its sneeze on beat ${at} comes after its ${beats} beats`);
      if (during) errors.push(`song '${id}': its sneeze on beat ${at}, with a breath from ${breath.toFixed(1)}, meets the note on beat ${during.at}`);
    }
    if (song.sneezes.some((at, i) => i > 0 && at <= song.sneezes[i - 1])) errors.push(`song '${id}': its sneezes aren't in order`);
  } catch (e) { errors.push(`song '${id}': ${(e as Error).message}`); }
}

const unlisted = filesUnder(DIR)
  .filter(f => /\.[a-z0-9]+$/i.test(f) && !listed.has(f));
for (const f of unlisted) errors.push(`unlisted ${DIR}${f} (add it to src/assets/manifest.ts, or delete it)`);

console.log(`${listed.size} files listed, ${Object.keys(ANIMS).length} animations`);
for (const e of errors) console.log(`   ✗ ${e}`);
process.exit(errors.length ? 1 : 0);
