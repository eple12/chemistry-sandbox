// One UI art pixel = a whole number of device pixels, the same size the board starts at.
// --p is that pixel in CSS px; --app-w / --app-h snap the app to whole UI pixels so every edge lands on the grid.
import { defaultZoom } from '../model/store';

/** Smallest app size in UI pixels: both panels plus a usable board. */
const MIN_W = 620;
const MIN_H = 380;

export function applyUiScale() {
  const root = document.documentElement;
  const update = () => {
    const dpr = window.devicePixelRatio || 1;
    // a smaller window steps down to smaller UI pixels so panels and board keep their room
    let dev = defaultZoom();
    while (dev > 1 && ((window.innerWidth * dpr) / dev < MIN_W || (window.innerHeight * dpr) / dev < MIN_H)) dev--;
    const p = dev / dpr;
    root.style.setProperty('--p', `${p}px`);
    root.style.setProperty('--app-w', `${Math.floor(window.innerWidth / p) * p}px`);
    root.style.setProperty('--app-h', `${Math.floor(window.innerHeight / p) * p}px`);
  };
  update();
  window.addEventListener('resize', update);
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
