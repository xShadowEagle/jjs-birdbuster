// Phaser-free: the art tools draw the tracks from this.

/** The arrival's footprint puzzle: px of the ground's close-up, and the middles of its three tracks' rows, from its top. */
export const PUZZLE = { w: 200, h: 100, rows: [20, 50, 80] };
/** px a track's picture reaches above and below its row */
export const TRACK_REACH = 20;

export type TrackKind = 'cat' | 'rabbit' | 'bird';
type PrintKind = 'cat' | 'rabbitHind' | 'rabbitFront' | 'bird';
/** a print's middle, px across and from its row's middle, and the way it faces (radians) */
export interface Print { x: number; y: number; dir: number; kind: PrintKind }

const cat = (): Print[] => Array.from({ length: 8 }, (_, i) => ({ x: 12 + i * 25, y: i % 2 ? 4 : -4, dir: 0, kind: 'cat' }));

const rabbit = (): Print[] => Array.from({ length: 4 }, (_, i): Print[] => {
  const x = 10 + i * 48;
  return [
    { x, y: 2, dir: 0, kind: 'rabbitFront' }, { x: x + 8, y: -2.5, dir: 0, kind: 'rabbitFront' },
    { x: x + 24, y: -6, dir: 0, kind: 'rabbitHind' }, { x: x + 24, y: 6, dir: 0, kind: 'rabbitHind' },
  ];
}).flat();

function bird(): Print[] {
  const out: Print[] = [];
  const at = (t: number): [number, number] => [10 + 180 * t + 22 * Math.sin(Math.PI * 4 * t), 11 * Math.cos(Math.PI * 4 * t)];
  let last = at(0), walked = 0, side = 1;
  for (let t = 0; t <= 1; t += 0.0005) {
    const p = at(t);
    walked += Math.hypot(p[0] - last[0], p[1] - last[1]);
    if (walked >= 12) {
      const dir = Math.atan2(p[1] - last[1], p[0] - last[0]);
      out.push({ x: p[0] - Math.sin(dir) * side * 2.5, y: p[1] + Math.cos(dir) * side * 2.5, dir, kind: 'bird' });
      side = -side;
      walked = 0;
    }
    last = p;
  }
  return out;
}

export const TRACKS: Record<TrackKind, Print[]> = { cat: cat(), rabbit: rabbit(), bird: bird() };
