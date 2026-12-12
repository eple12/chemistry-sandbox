// Which arrangement the screen gets, and which side sheet is out on the smaller ones.
// wide: both panels beside the board. mid (tablet, phone on its side): panels slide over the board.
// narrow (phone): a dock at the bottom opens the panels as sheets.
import { useSyncExternalStore } from 'react';

export type Layout = 'wide' | 'mid' | 'narrow';
export type Sheet = null | 'library' | 'inspector';

let layout: Layout = 'wide';
let sheet: Sheet = null;
const subs = new Set<() => void>();
const ping = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};

export function setLayout(l: Layout) {
  if (l === layout) return;
  layout = l;
  if (l === 'wide') sheet = null;
  ping();
}
export const getLayout = () => layout;
export const useLayout = () => useSyncExternalStore(subscribe, () => layout);

export function setSheet(s: Sheet) {
  if (s === sheet) return;
  sheet = s;
  ping();
}
export const getSheet = () => sheet;
export const useSheet = () => useSyncExternalStore(subscribe, () => sheet);
/** Panels lie over the board: picking something to place puts them away. */
export const compact = () => layout !== 'wide';

/** A finger, not a mouse: the device has no hover. */
export const coarse = () => window.matchMedia('(pointer: coarse)').matches;
