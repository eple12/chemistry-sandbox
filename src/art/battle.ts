// Pixel art for the first-visit encounter, one character per art pixel; '.' is empty.
// The dog is traced from the reference the user gave; the rest is drawn here in the same manner.
import { pixelsUrl } from './icons';

const COLORS: Record<string, number> = {
  r: 0xff0000, // heart
  W: 0xffffff, // fur, bubble
  K: 0x000000, // outline, eyes
  B: 0x6b4a2b, // chew outline
  T: 0xe9d6a6, // chew
  S: 0xc9ab72, // chew shade
};

export const HEART = ['.rr..rr.', 'rrrrrrrr', 'rrrrrrrr', 'rrrrrrrr', '.rrrrrr.', '..rrrr..', '...rr...'];

/** The speech bubble over the player, with an exclamation mark. */
export const BANG = [
  '.KKKKKKKK.',
  'KWWWWWWWWK',
  'KWWWKKWWWK',
  'KWWWKKWWWK',
  'KWWWKKWWWK',
  'KWWWWWWWWK',
  'KWWWKKWWWK',
  'KWWWWWWWWK',
  '.KKKWKKKK.',
  '...KWK....',
  '....K.....',
];

export const DOG = [
  '..K.KKKK.K............',
  '.KWKWWWWKWK...........',
  '.KWWWWWWWWK...........',
  '.KWWWWWWWWWK..........',
  'KWWKWWKWWWWKK.....K...',
  'KWWWWWWWWWWWWKK..KWK..',
  'KWWWKKWWWWWWWWWKKKWK..',
  'KWKWKWWKWWWWWWWWWWWK..',
  'KWWKKKKWWWWWWWWWWWWK..',
  'KWWWWWWWWWWWWWWWWWWK..',
  'KWWWWWWWWWWWWWWWWWWK..',
  'KWWWWWWWWWWWWWWWWWWK..',
  'KWWWWWWWWWWWWWWWWWWK..',
  'KWWWWWWWWWWWWWWWWWK...',
  '.KWWWWWWWWWWWWWWWWK...',
  '.KWWKKWWKKKKWWKKWWK...',
  '.KWK.KWWK..KWWKKWK....',
  '..K..KWK...KWK..K.....',
  '......K.....K.........',
];

/** A dog chew, for the main menu: pressing it plays the encounter again. */
export const CHEW = [
  '.BB..........BB.',
  'BTTB........BTTB',
  'BTTTBBBBBBBBTTTB',
  'BTTTTTTTTTTTTTTB',
  'BTTTTSSSSSSTTTTB',
  'BTTTBBBBBBBBTTTB',
  'BTTB........BTTB',
  '.BB..........BB.',
];

// ---- menu buttons: icons and labels, X is the ink ----

export const ICON_HEART = HEART;
export const ICON_FIGHT = ['......XX', '.....XXX', '....XXX.', '...XXX..', 'X.XXX...', '.XXX....', 'XX.X....', 'XX......'];
export const ICON_ACT = ['...X...', '....X..', '.X...X.', '..X..X.', '..X...X', '..X..X.', '.X...X.', '....X..', '...X...'];
export const ICON_ITEM = ['...XX...', '..X..X..', '...XX...', '..XXXX..', '.XXXXXX.', 'XXX..XXX', 'XX.XX.XX', 'XX.XX.XX', 'XXX..XXX', '.XXXXXX.'];
export const ICON_MERCY = ['X......X', '.X....X.', '..X..X..', '...XX...', '...XX...', '..X..X..', '.X....X.', 'X......X'];

const G: Record<string, string[]> = {
  F: ['XXXXXX', 'XXXXXX', 'XX....', 'XX....', 'XXXXX.', 'XXXXX.', 'XX....', 'XX....', 'XX....', 'XX....', 'XX....', 'XX....'],
  I: ['XXXXX', 'XXXXX', '.XX..', '.XX..', '.XX..', '.XX..', '.XX..', '.XX..', '.XX..', '.XX..', 'XXXXX', 'XXXXX'],
  G: ['.XXXX.', 'XXXXXX', 'XX..XX', 'XX....', 'XX....', 'XX.XXX', 'XX.XXX', 'XX..XX', 'XX..XX', 'XX..XX', 'XXXXXX', '.XXXX.'],
  H: ['XX..XX', 'XX..XX', 'XX..XX', 'XX..XX', 'XX..XX', 'XXXXXX', 'XXXXXX', 'XX..XX', 'XX..XX', 'XX..XX', 'XX..XX', 'XX..XX'],
  T: ['XXXXXXX', 'XXXXXXX', '..XXX..', '..XXX..', '..XXX..', '..XXX..', '..XXX..', '..XXX..', '..XXX..', '..XXX..', '..XXX..', '..XXX..'],
  E: ['XXXXXX', 'XXXXXX', 'XX....', 'XX....', 'XXXXX.', 'XXXXX.', 'XX....', 'XX....', 'XX....', 'XX....', 'XXXXXX', 'XXXXXX'],
  M: ['XX....XX', 'XXX..XXX', 'XXXXXXXX', 'XXXXXXXX', 'XX.XX.XX', 'XX.XX.XX', 'XX....XX', 'XX....XX', 'XX....XX', 'XX....XX', 'XX....XX', 'XX....XX'],
  R: ['XXXXX.', 'XXXXXX', 'XX..XX', 'XX..XX', 'XX..XX', 'XXXXX.', 'XXXX..', 'XX.XX.', 'XX.XX.', 'XX..XX', 'XX..XX', 'XX..XX'],
  C: ['.XXXX.', 'XXXXXX', 'XX..XX', 'XX....', 'XX....', 'XX....', 'XX....', 'XX....', 'XX....', 'XX..XX', 'XXXXXX', '.XXXX.'],
  Y: ['XX...XX', 'XX...XX', 'XX...XX', '.XX.XX.', '.XXXXX.', '..XXX..', '..XXX..', '..XXX..', '..XXX..', '..XXX..', '..XXX..', '..XXX..'],
  // ACT's letters are wider than the rest
  a: ['..XXXXX..', '.XXXXXXX.', 'XX.....XX', 'XX.....XX', 'XX.....XX', 'XXXXXXXXX', 'XXXXXXXXX', 'XX.....XX', 'XX.....XX', 'XX.....XX', 'XX.....XX', 'XX.....XX'],
  c: ['.XXXXXXX.', 'XXXXXXXXX', 'XX.....XX', 'XX.......', 'XX.......', 'XX.......', 'XX.......', 'XX.......', 'XX.......', 'XX.....XX', 'XXXXXXXXX', '.XXXXXXX.'],
  t: ['XXXXXXXXX', 'XXXXXXXXX', '...XXX...', '...XXX...', '...XXX...', '...XXX...', '...XXX...', '...XXX...', '...XXX...', '...XXX...', '...XXX...', '...XXX...'],
};

const word = (letters: string) =>
  Array.from({ length: 12 }, (_, y) => [...letters].map((l) => G[l][y]).join('.'));

export const LABEL = { fight: word('FIGHT'), act: word('act'), item: word('ITEM'), mercy: word('MERCY') };


// ---- LV / HP row: chunky figures, 8 rows tall (HP, 6) ----

const FIG: Record<string, string[]> = {
  L: ['XX....', 'XX....', 'XX....', 'XX....', 'XX....', 'XX....', 'XXXXXX', 'XXXXXX'],
  V: ['XX...XX', 'XX...XX', 'XX...XX', 'XX...XX', 'XX...XX', '.XX.XX.', '.XXXXX.', '..XXX..'],
  '1': ['.XX..', 'XXX..', '.XX..', '.XX..', '.XX..', '.XX..', 'XXXX.', 'XXXX.'],
  '2': ['.XXXX.', 'XXXXXX', '....XX', '..XXX.', '.XXX..', 'XX....', 'XXXXXX', 'XXXXXX'],
  '0': ['.XXXX.', 'XXXXXX', 'XX..XX', 'XX..XX', 'XX..XX', 'XX..XX', 'XXXXXX', '.XXXX.'],
  '/': ['.....', '.....', '....X', '...X.', '...X.', '..X..', '.X...', '.X...'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};
const FIG_HP: Record<string, string[]> = {
  H: ['XX.XX', 'XX.XX', 'XXXXX', 'XX.XX', 'XX.XX', 'XX.XX'],
  P: ['XXXX.', 'XX.XX', 'XXXX.', 'XX...', 'XX...', 'XX...'],
};
const spell = (font: Record<string, string[]>, text: string) =>
  font[text[0]].map((_, y) => [...text].map((c) => font[c][y]).join('.'));

export const STAT = { lv: spell(FIG, 'LV 1'), hp: spell(FIG_HP, 'HP'), hpNow: spell(FIG, '20 / 20') };

/** PNG data URL of the art at 1 px per art px; X takes the ink colour. */
function url(rows: string[], ink: number): string {
  const w = rows[0].length;
  const words = new Uint32Array(w * rows.length);
  const abgr = (c: number) => (0xff000000 | ((c & 255) << 16) | (c & 0xff00) | ((c >> 16) & 255)) >>> 0;
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const c = ch === 'X' ? ink : COLORS[ch];
      if (c !== undefined) words[y * w + x] = abgr(c);
    }),
  );
  return pixelsUrl(w, rows.length, words);
}

const cache = new Map<string, string>();
export function spriteUrl(rows: string[], ink = 0xffffff): string {
  const key = ink + rows.join('/');
  let u = cache.get(key);
  if (!u) cache.set(key, (u = url(rows, ink)));
  return u;
}
