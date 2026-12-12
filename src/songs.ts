import type { TextKey } from './texts/en';
import type { BiomeId } from './world/biomes';

export interface TuneDef {
  /** beats a minute */
  bpm: number;
  /** beats a bar */
  meter: number;
  /** The tune, bar by bar between `|`: a note's name and octave, or `r` for a rest, is a beat long; each `-` adds a beat, `.` makes it 1.5 and `/` half a beat. */
  tune: string;
  /** a chord a bar, for the oom-pah or oom-pah-pah under the tune */
  chords: string;
  /** sleigh bells on every beat */
  bells?: boolean;
}

export interface SongDef extends TuneDef {
  name: TextKey;
  biome: BiomeId;
  /** the beats Bobo sneezes on, each in a rest */
  sneezes: number[];
  /** px/s the way home goes by */
  speed: number;
}

/** MIDI numbers: the bass, then the two notes on the off-beats */
export const CHORDS = {
  C: [48, 64, 67],
  F: [41, 65, 69],
  G7: [43, 65, 71],
  G: [43, 62, 67],
  D7: [50, 66, 72],
} satisfies Record<string, [number, number, number]>;
export type ChordName = keyof typeof CHORDS;

export const SONGS = {
  home: {
    name: 'level.home', biome: 'snow', bpm: 80, meter: 3, sneezes: [26, 65], speed: 30,
    tune: `
      G4. A4/ G4 | E4-- | G4. A4/ G4 | E4-- |
      D5- D5 | B4-- | C5- C5 | G4-- |
      r-- |
      A4- A4 | C5. B4/ A4 | G4. A4/ G4 | E4-- |
      A4- A4 | C5. B4/ A4 | G4. A4/ G4 | E4-- |
      D5- D5 | F5. D5/ B4 | C5-- | E5-- |
      r-- |
      C5. G4/ E4 | G4. F4/ D4 | C4-- | r-- |`,
    chords: 'C C C C G7 G7 C C C F F C C F F C C G7 G7 C C C C G7 C C',
  },
} satisfies Record<string, SongDef>;

export type SongId = keyof typeof SONGS;

/** s Bobo breathes in before he sneezes */
export const SNEEZE_LEAD = 0.9;

/** Music the synth plays: `MUSIC`'s tracks with no files, made once and looped like the others. */
export const TUNES = {
  'deck-the-halls': {
    bpm: 132, meter: 2, bells: true,
    tune: `
      G5. F5/ | E5 D5 | C5 D5 | E5 C5 | D5/ E5/ F5/ D5/ | E5. D5/ | C5 B4 | C5- |
      G5. F5/ | E5 D5 | C5 D5 | E5 C5 | D5/ E5/ F5/ D5/ | E5. D5/ | C5 B4 | C5- |
      D5. E5/ | F5 D5 | E5. F5/ | G5 D5 | E5/ F5/ G5 | A5/ B5/ C6 | B5 A5 | G5- |
      G5. F5/ | E5 D5 | C5 D5 | E5 C5 | A5/ A5/ A5/ A5/ | G5. F5/ | E5 D5 | C5- |`,
    chords: 'C C C C G7 C G7 C C C C C G7 C G7 C G7 G7 C G C D7 D7 G C C C C F C G7 C',
  },
} satisfies Record<string, TuneDef>;

export type Lane = 0 | 1;

export interface ChartNote {
  /** MIDI number */
  pitch: number;
  /** beats from the song's start */
  at: number;
  beats: number;
  /** 0 left, 1 right */
  lane: Lane;
}

/** notes this long or longer are held, and for this long from their start (beats): the voice sings on */
export const HOLD_BEATS = 3, HELD_BEATS = 2;

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** The tune's notes, rests left out. Throws if a bar doesn't add up to the meter. */
export function chartOf(song: TuneDef): { notes: ChartNote[]; beats: number; chords: ChordName[] } {
  const notes: ChartNote[] = [];
  let at = 0, lane: Lane = 0, last = -1;
  const bars = song.tune.split('|').map(b => b.trim()).filter(Boolean);
  bars.forEach((bar, i) => {
    const start = at;
    for (const token of bar.split(/\s+/)) {
      // a note needs its octave, a rest has none
      const m = /^(?:([A-G])(\d)|r)([-./]*)$/.exec(token);
      if (!m) throw new Error(`bar ${i + 1}: can't read ${token}`);
      const [, name, octave, marks] = m;
      const beats = marks === '.' ? 1.5 : marks === '/' ? 0.5 : 1 + marks.length;
      if (name) {
        const pitch = 12 * (Number(octave) + 1) + STEPS[name];
        if (last >= 0 && pitch !== last) lane = pitch > last ? 1 : 0;
        notes.push({ pitch, at, beats, lane });
        last = pitch;
      }
      at += beats;
    }
    if (at - start !== song.meter) throw new Error(`bar ${i + 1} has ${at - start} beats, not ${song.meter}`);
  });
  const chords = song.chords.split(/\s+/) as ChordName[];
  const unknown = chords.find(c => !(c in CHORDS));
  if (unknown) throw new Error(`no chord ${unknown} in CHORDS`);
  if (chords.length !== bars.length) throw new Error(`${chords.length} chords for ${bars.length} bars`);
  return { notes, beats: at, chords };
}

/** Beat `b` of the oom-pah under a tune, in MIDI numbers: on a bar's first beat the bass, else the two notes on the off-beats. A beat before the first has the first bar's chord. */
export function oomPah(chords: readonly ChordName[], meter: number, b: number): { oom: number } | { pah: [number, number] } {
  const [bass, a, c] = CHORDS[chords[Math.max(0, Math.floor(b / meter))]];
  return (b % meter + meter) % meter === 0 ? { oom: bass } : { pah: [a, c] };
}

export const hertz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
