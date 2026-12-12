// 2:1 pixel isometric projection.
// World: x, y in tiles on the board, z in art px above the board. One tile edge is 2.5 cm.
// A 1 x 1 x 16 px block projects to the hexagon whose vertices and centre are the grid dots.
import type { Pt } from '../art/raster';

export const HALF_W = 16;
export const HALF_H = 8;
/** Art px of height per tile of length, so a cube of one tile reads as a cube. */
export const Z_PER_TILE = 16;
export const CM_PER_TILE = 2.5;

export const project = (x: number, y: number, z = 0): Pt => [(x - y) * HALF_W, (x + y) * HALF_H - z];

export function unproject(sx: number, sy: number): { x: number; y: number } {
  const a = sx / HALF_W;
  const b = sy / HALF_H;
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

/** Light: direction toward the key, in world units (x, y tiles, z tiles). From the left, a little in front. */
const L = (() => {
  const v = [-0.3, 0.62, 0.78];
  const n = Math.hypot(v[0], v[1], v[2]);
  return v.map((c) => c / n) as [number, number, number];
})();
export const KEY = L;
const AMBIENT = 0.38;

/** Lit share for a face normal, 0..1. */
export const lit = (nx: number, ny: number, nz: number) =>
  AMBIENT + (1 - AMBIENT) * Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);

/** Where a point at height z (art px) falls on the board along the key, as a board offset in tiles. */
export function shadowOffset(z: number): { dx: number; dy: number } {
  const zt = z / Z_PER_TILE;
  return { dx: (-L[0] / L[2]) * zt, dy: (-L[1] / L[2]) * zt };
}
