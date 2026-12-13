import { createRoot } from 'react-dom/client';
import './ui/theme.css';
import { css } from './art/color';
import { UI } from './art/palette';
import { applyUiScale } from './ui/scale';
import { App } from './App';
import { store } from './model/store';
import { saveThumb } from './model/thumb';
import { resumeCloud } from './cloud/cloud';
import { whenGlyphsLoad } from './art/text';

const root = document.documentElement;
for (const [k, v] of Object.entries(UI)) root.style.setProperty(`--c-${k}`, css(v));
applyUiScale();

createRoot(document.getElementById('root')!).render(<App />);
resumeCloud();
// letters drawn on the board from the web font: draw again once it is in
whenGlyphsLoad(() => store.set({ computed: store.get().computed + 1 }));

// Handle for checks in the browser console during development.
if (import.meta.env.DEV)
  Promise.all([import('./model/store'), import('./cloud/cloud'), import('./ui/layout')]).then(([m, c, l]) =>
    Object.assign(window, { __store: m.store, __cloud: c.devCloud, __sheet: l.setSheet }),
  );

// Leaving the page keeps the latest work and its picture.
const keep = () => store.get().screen === 'editor' && saveThumb();
window.addEventListener('pagehide', keep);
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && keep());

// Installable as an app (Android Chrome and others): the worker keeps it running offline.
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {}));
