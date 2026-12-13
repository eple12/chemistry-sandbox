// One UI art pixel = a whole number of device pixels, the same size the board starts at.
// --p is that pixel in CSS px; --app-w / --app-h snap the app to whole UI pixels so every edge lands on the grid.
import { defaultZoom } from '../model/store';
import { coarse, setLayout } from './layout';

/** Smallest app size in UI pixels for both panels beside a usable board. */
const MIN_W = 620;
/** Below this the panels slide over the board; below NARROW_W the phone layout with a dock. */
const MID_H = 300;
const NARROW_W = 440;
/** A mouse screen keeps its big pixels unless even the phone layout would not fit in them. */
const FLOOR_W = 320;
const FLOOR_H = 260;
/** A phone aims for this many UI pixels across, without UI pixels smaller than MIN_TOUCH_P CSS px. */
const PHONE_W = 300;
const MIN_TOUCH_P = 1.25;

export function applyUiScale() {
  const root = document.documentElement;
  const update = () => {
    const dpr = window.devicePixelRatio || 1;
    // a smaller window steps down to smaller UI pixels so panels and board keep their room
    const touch = coarse();
    let dev = defaultZoom();
    if (touch) {
      // fingers need pixels big enough to tap: a small screen gets the phone layout instead of a tiny UI
      while (dev > 1 && (window.innerWidth * dpr) / dev < PHONE_W && (dev - 1) / dpr >= MIN_TOUCH_P) dev--;
    } else {
      // a smaller layout before smaller pixels: on a laptop, half-size text is worse than panels that slide over
      while (dev > 1 && (dev - 1) / dpr >= 1 && ((window.innerWidth * dpr) / dev < FLOOR_W || (window.innerHeight * dpr) / dev < FLOOR_H)) dev--;
    }
    const p = dev / dpr;
    const w = window.innerWidth / p;
    const h = window.innerHeight / p;
    const l = w < NARROW_W ? 'narrow' : w < MIN_W || h < MID_H ? 'mid' : 'wide';
    root.dataset.layout = l;
    root.classList.toggle('touch', touch);
    setLayout(l);
    root.style.setProperty('--p', `${p}px`);
    root.style.setProperty('--app-w', `${Math.floor(window.innerWidth / p) * p}px`);
    root.style.setProperty('--app-h', `${Math.floor(window.innerHeight / p) * p}px`);
  };
  update();
  window.addEventListener('resize', update);
  // a tablet that gets a mouse, or loses it
  window.matchMedia('(pointer: coarse)').addEventListener('change', update);
  let mq: MediaQueryList | null = null;
  const watch = () => {
    mq?.removeEventListener('change', onDpr);
    mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    mq.addEventListener('change', onDpr);
  };
  const onDpr = () => {
    update();
    watch();
  };
  watch();
}
