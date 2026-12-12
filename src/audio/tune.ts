import { CHORDS, chartOf, hertz, type ChordName, type TuneDef } from '../songs';
import { schedule, type Tone } from './sfx';

/** near the music files' loudness, short of clipping */
const GAIN = 2;
/** louder than this, a sample is squeezed into what's left below 1 */
const KNEE = 0.7;
/** s between echoes, the share each keeps of the last, how loud they come in; s the last ones ring past the end */
const ECHO = { s: 0.34, keeps: 0.28, wet: 0.3, tail: 2 };
/** a chord's bass on the off-beat, and its tones for the harmony and the pads (MIDI) */
const VOICING: Record<ChordName, { fifth: number; tones: number[] }> = {
  C: { fifth: 43, tones: [60, 64, 67] },
  F: { fifth: 48, tones: [60, 65, 69] },
  G7: { fifth: 50, tones: [59, 62, 65] },
  G: { fifth: 50, tones: [59, 62, 67] },
  D7: { fifth: 45, tones: [62, 66, 72] },
};

/** `s`: how long the note is */
const VOICES = {
  note: (f: number, s: number): Tone[] => [
    { f0: f, dur: Math.max(0.35, s * 0.95), type: 'triangle', vol: 0.03 },
    { f0: f * 2, dur: 0.2, type: 'sine', vol: 0.012 },
    { f0: f * 4, dur: 0.12, type: 'sine', vol: 0.004 },
  ],
  harmony: (f: number, s: number): Tone[] => [{ f0: f, dur: Math.max(0.3, s * 0.9), type: 'triangle', vol: 0.016 }],
  oom: (f: number): Tone[] => [{ f0: f, dur: 0.55, type: 'triangle', vol: 0.04 }, { f0: f / 2, dur: 0.5, type: 'sine', vol: 0.025 }],
  pad: (fs: number[], s: number): Tone[] => fs.map(f0 => ({ f0, dur: s * 1.1, type: 'sine', vol: 0.006, attack: 0.08 })),
  pah: (bass: number, fs: number[]): Tone[] => [{ f0: bass, dur: 0.4, type: 'triangle', vol: 0.028 }, ...fs.map((f0): Tone => ({ f0, dur: 0.22, type: 'sine', vol: 0.01 }))],
  bells: (beat: number): Tone[] => [0, 0.05, 0.09].map(at => ({ f0: 5200 + 300 * Math.sin(at * 90 + beat), dur: 0.05, type: 'square', vol: 0.0016, at })),
};

/** the chord's tone a third or more under `pitch` */
const under = (pitch: number, tones: number[]): number => {
  const below = tones.flatMap(t => [t - 12, t, t + 12]).filter(t => t <= pitch - 3);
  return below.length ? Math.max(...below) : pitch - 5;
};

const squeeze = (x: number): number => {
  const a = Math.abs(x);
  return a <= KNEE ? x : Math.sign(x) * (KNEE + (1 - KNEE) * Math.tanh((a - KNEE) / (1 - KNEE)));
};

/** The tune once through, with a harmony, an oom-pah, pads and an echo: `rate` samples a second. */
export async function renderTune(def: TuneDef, rate: number): Promise<AudioBuffer> {
  const { notes, beats, chords } = chartOf(def), spb = 60 / def.bpm, len = Math.ceil(beats * spb * rate);
  const ctx = new OfflineAudioContext(1, len + ECHO.tail * rate, rate);
  const dry = ctx.createGain(), echo = ctx.createDelay(1), keeps = ctx.createGain(), wet = ctx.createGain(), out = ctx.createGain();
  echo.delayTime.value = ECHO.s;
  keeps.gain.value = ECHO.keeps;
  wet.gain.value = ECHO.wet;
  out.gain.value = GAIN;
  dry.connect(out);
  dry.connect(echo).connect(keeps).connect(echo);
  echo.connect(wet).connect(out);
  out.connect(ctx.destination);
  const at = (beat: number, tones: Tone[]) => schedule(ctx, dry, tones, beat * spb);
  const chordOf = (beat: number) => chords[Math.floor(beat / def.meter)];
  for (const n of notes) {
    const s = n.beats * spb;
    at(n.at, VOICES.note(hertz(n.pitch), s));
    at(n.at, VOICES.harmony(hertz(under(n.pitch, VOICING[chordOf(n.at)].tones)), s));
  }
  for (let b = 0; b < beats; b++) {
    const chord = chordOf(b), { fifth, tones } = VOICING[chord];
    if (b % def.meter === 0) {
      at(b, VOICES.oom(hertz(CHORDS[chord][0])));
      at(b, VOICES.pad(tones.map(hertz), def.meter * spb));
    } else at(b, VOICES.pah(hertz(fifth), tones.slice(1).map(hertz)));
    if (def.bells) at(b, VOICES.bells(b));
  }
  const full = (await ctx.startRendering()).getChannelData(0), loop = new AudioBuffer({ length: len, sampleRate: rate, numberOfChannels: 1 });
  // what rings past the end comes in again at the start, as when it loops: no seam
  const samples = full.slice(0, len);
  for (let i = len; i < full.length; i++) samples[i % len] += full[i];
  for (let i = 0; i < len; i++) samples[i] = squeeze(samples[i]);
  loop.copyToChannel(samples, 0);
  return loop;
}
