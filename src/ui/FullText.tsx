// Text cut short by .fit, .clamp, .name, a card title or a folder name shows whole:
// under the mouse while it rests there, or for a moment after a finger taps it.
import { useEffect, useState } from 'react';

const CUT = '.fit, .clamp, .name, .fname, .pick';

const cutShort = (el: HTMLElement) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
const textOf = (el: HTMLElement) => (el instanceof HTMLInputElement ? el.value : (el.textContent ?? '')).trim();

type Tip = { text: string; x: number; y: number } | null;

export function FullText() {
  const [tip, setTip] = useState<Tip>(null);
  useEffect(() => {
    let over: HTMLElement | null = null;
    let timer = 0;
    const show = (el: HTMLElement) => {
      // an input being typed in shows its own text
      if (el === document.activeElement || !cutShort(el)) return setTip(null);
      const r = el.getBoundingClientRect();
      setTip({ text: textOf(el), x: r.left, y: r.bottom + 2 });
    };
    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const el = (e.target as HTMLElement).closest?.(CUT) as HTMLElement | null;
      if (el === over) return;
      over = el;
      clearTimeout(timer);
      setTip(null);
      if (el) timer = window.setTimeout(() => show(el), 350);
    };
    const onDown = (e: PointerEvent) => {
      clearTimeout(timer);
      setTip(null);
      if (e.pointerType === 'mouse') return;
      const el = (e.target as HTMLElement).closest?.(CUT) as HTMLElement | null;
      if (!el) return;
      show(el);
      timer = window.setTimeout(() => setTip(null), 1800);
    };
    document.addEventListener('pointerover', onOver);
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerdown', onDown, true);
    };
  }, []);
  if (!tip) return null;
  return <FullTip tip={tip} />;
}

function FullTip({ tip }: { tip: NonNullable<Tip> }) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  // keep it on screen; above the text when there is no room below
  let { x, y } = tip;
  if (box) {
    const r = box.getBoundingClientRect();
    x = Math.max(2, Math.min(x, window.innerWidth - r.width - 2));
    if (y + r.height > window.innerHeight - 2) y = Math.max(2, y - r.height - 24);
  }
  return (
    <div ref={setBox} className="fulltext" style={{ left: x, top: y }}>
      {tip.text}
    </div>
  );
}
