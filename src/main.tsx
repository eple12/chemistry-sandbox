import { createRoot } from 'react-dom/client';
import './ui/theme.css';
import { css } from './art/color';
import { UI } from './art/palette';
import { applyUiScale } from './ui/scale';
import { App } from './App';
import { store } from './model/store';
import { saveThumb } from './model/thumb';
import { resumeCloud } from './cloud/cloud';

const root = document.documentElement;
for (const [k, v] of Object.entries(UI)) root.style.setProperty(`--c-${k}`, css(v));
applyUiScale();

createRoot(document.getElementById('root')!).render(<App />);
resumeCloud();

// Handle for checks in the browser console during development.
if (import.meta.env.DEV) import('./model/store').then((m) => Object.assign(window, { __store: m.store }));

// Leaving the page keeps the latest work and its picture.
const keep = () => store.get().screen === 'editor' && saveThumb();
window.addEventListener('pagehide', keep);
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && keep());
