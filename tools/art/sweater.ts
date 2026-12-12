export const SWEATER = { body: 0xc8303c, shade: 0x9a2232, rib: 0x8a1c2a, cream: 0xf2ece0, green: 0x3a9a52, snow: 0xffffff };

/** Its knit at a column and a row down from the collar, or null where it's plain. */
export function knit(col: number, row: number): number | null {
  if (row >= 3 && row <= 5) return row === 4 ? (col % 2 === 0 ? SWEATER.body : SWEATER.cream) : col % 2 === 0 ? SWEATER.cream : SWEATER.green;
  if ((row === 1 || row === 7) && (col + row) % 3 === 0) return SWEATER.snow;
  return null;
}
