// Home-screen icons for the installed app: the flask mark (src/art/logo.ts, read off in the browser)
// scaled by whole pixels onto the board colour. usage: node scripts/app-icons.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const PAL = ['6290e7', '1e1d26', 'eef6fa', 'ffffff', 'c4dce8', '6f8797', '97b8f5', '3c6bcd', '224591'];
const ROWS = [
  '.............a..........', '..........a.............', '......bbbbbbbbbbbb......', '......bccccccccccb......',
  '......bbbdeeeefbbb......', '........bdeeeefb........', '........bdeeeefb........', '........bdeeeefb........',
  '........bdgeeefb........', '........bdeeeefb........', '........bdeeeefb........', '.......bdeeeeeefb.......',
  '.......bdeeeeeefb.......', '......bdeeeegeeefb......', '......bdeeeeeeeefb......', '.....bdeeeeeeeeeefb.....',
  '.....bggggggggggggb.....', '....bgaaaaaaaaaahhib....', '....bgaaaadaaaaahhib....', '...bgaaaaaaaadaahhhib...',
  '...bgaaaaaaaaaaahhhib...', '..bgaaaaadaaaaaaahhhib..', '..bgaaaaaaaaaaadahhhib..', '.bgaaaaaaaadaaaaahhhhib.',
  '.bgaaaaaaaaaaaaaahhhhib.', '..bbbbbbbbbbbbbbbbbbbb..',
];
const BG = 'f7f6f2';
const rgb = (h) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function icon(size, scale) {
  const w = ROWS[0].length * scale;
  const h = ROWS.length * scale;
  const ox = Math.round((size - w) / 2);
  const oy = Math.round((size - h) / 2);
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const ch = ROWS[Math.floor((y - oy) / scale)]?.[Math.floor((x - ox) / scale)];
      const inside = x >= ox && y >= oy && x < ox + w && y < oy + h;
      const c = rgb(inside && ch && ch !== '.' ? PAL[ch.charCodeAt(0) - 97] : BG);
      raw.set(c, y * (size * 3 + 1) + 1 + x * 3);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
// "any" icons fill more of the square; the maskable one keeps the mark inside the circle launchers cut out
writeFileSync('public/icon-192.png', icon(192, 6));
writeFileSync('public/icon-512.png', icon(512, 14));
writeFileSync('public/icon-maskable-512.png', icon(512, 11));
writeFileSync('public/apple-touch-icon.png', icon(180, 6));
console.log('icons written');
