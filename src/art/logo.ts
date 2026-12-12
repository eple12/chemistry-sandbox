// The app's mark: a pixel Erlenmeyer flask, one character per art pixel.
import { ACCENT, GLASS, INK } from './palette';
import type { Hex } from './color';
import { pixelsUrl } from './icons';

const ART = [
  '.............b..........',
  '..........b.............',
  '......kkkkkkkkkkkk......',
  '......krrrrrrrrrrk......',
  '......kkkwggggekkk......',
  '........kwggggek........',
  '........kwggggek........',
  '........kwggggek........',
  '........kwlgggek........',
  '........kwggggek........',
  '........kwggggek........',
  '.......kwggggggek.......',
  '.......kwggggggek.......',
  '......kwgggglgggek......',
  '......kwggggggggek......',
  '.....kwggggggggggek.....',
  '.....kllllllllllllk.....',
  '....klbbbbbbbbbbBBdk....',
  '....klbbbbwbbbbbBBdk....',
  '...klbbbbbbbbwbbBBBdk...',
  '...klbbbbbbbbbbbBBBdk...',
  '..klbbbbbwbbbbbbbBBBdk..',
  '..klbbbbbbbbbbbwbBBBdk..',
  '.klbbbbbbbbwbbbbbBBBBdk.',
  '.klbbbbbbbbbbbbbbBBBBdk.',
  '..kkkkkkkkkkkkkkkkkkkk..',
];

const COLORS: Record<string, Hex> = {
  k: INK,
  g: GLASS.tint,
  r: GLASS.rim,
  w: GLASS.hi,
  e: GLASS.edge,
  l: ACCENT[4],
  b: ACCENT[3],
  B: ACCENT[2],
  d: ACCENT[1],
};

export const LOGO_W = ART[0].length;
export const LOGO_H = ART.length;

let url: string | null = null;

/** PNG data URL of the mark at 1 px per art px; empty cells are transparent. */
export function logoUrl(): string {
  if (url) return url;
  const words = new Uint32Array(LOGO_W * LOGO_H);
  ART.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const c = COLORS[ch];
      if (c !== undefined) words[y * LOGO_W + x] = (0xff000000 | ((c & 255) << 16) | (c & 0xff00) | ((c >> 16) & 255)) >>> 0;
    }),
  );
  url = pixelsUrl(LOGO_W, LOGO_H, words);
  return url;
}
