// First visit: the first button a person goes to press starts a battle, as in a certain RPG. A heart
// appears under the pointer with an exclamation mark over it, the screen flashes, the heart flies to FIGHT,
// and a dog stands in the way until the robot check is passed (ACT, then the box). The text box also tells
// an AI agent where the lab API is.
// The battle is laid out on a 320 x 240 grid of its own ("native" pixels); u is one of them in CSS px.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getLang, t } from '../i18n';
import { BANG, CHEW, DOG, HEART, ICON_ACT, ICON_FIGHT, ICON_ITEM, ICON_MERCY, LABEL, spriteUrl, STAT } from '../art/battle';

export const REPO = 'https://github.com/eple12/chemistry-sandbox';
const LAB = REPO + '#the-headless-lab';
const SEEN = 'chem-sandbox:encounter';

const ORANGE = 0xf67c33;
const YELLOW = 0xffff00;

const seen = () => {
  try {
    return localStorage.getItem(SEEN) === '1';
  } catch {
    return false;
  }
};

type Phase = 'idle' | 'alert' | 'flash' | 'swirl' | 'battle' | 'gone';
type View = 'main' | 'act' | 'say';
type Line = { text: string; href?: string };

/** A control a person would press. */
const CLICKABLE = 'button, a[href], [role="button"], input, select, summary, label';
function pressable(el: Element | null): boolean {
  if (!el) return false;
  return !!el.closest(CLICKABLE) || getComputedStyle(el).cursor === 'pointer';
}

/** One UI pixel in CSS px (the app's own --p). */
const uiPx = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--p')) || 2;

/** One native pixel in CSS px: the biggest that fits the window, a whole number of device pixels. */
function useUnit() {
  const calc = () => {
    const dpr = window.devicePixelRatio || 1;
    return Math.max(0.5, Math.floor(Math.min(window.innerWidth / 320, window.innerHeight / 240) * dpr) / dpr);
  };
  const [u, setU] = useState(calc);
  useEffect(() => {
    const f = () => setU(calc());
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return u;
}

let replay: ((x: number, y: number) => void) | null = null;

/** A dog chew in a corner of the main menu: the encounter again, from where it was pressed. */
export function ChewButton() {
  return (
    <button
      className="ibtn chew"
      data-tip={t('Robot check')}
      aria-label={t('Robot check')}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        // a key press has no pointer: start from the button
        const key = e.detail === 0;
        replay?.(key ? r.left + r.width / 2 : e.clientX, key ? r.top + r.height / 2 : e.clientY);
      }}
    >
      <img src={spriteUrl(CHEW)} alt="" draggable={false} />
    </button>
  );
}

export function Encounter() {
  const [phase, setPhase] = useState<Phase>(seen() ? 'gone' : 'idle');
  const [at, setAt] = useState({ x: 0, y: 0 });

  const begin = useCallback((x: number, y: number) => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setAt({ x, y });
    setPhase('alert');
  }, []);

  // the main menu can play it again
  useEffect(() => {
    replay = (x, y) => phase === 'gone' && begin(x, y);
    return () => {
      replay = null;
    };
  }, [phase, begin]);

  // waiting for the first press
  useEffect(() => {
    if (phase !== 'idle') return;
    const down = (e: PointerEvent) => {
      if (e.button > 0 || !pressable(e.target as Element)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      begin(e.clientX, e.clientY);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const el = document.activeElement;
      if (!el || el === document.body || !pressable(el)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const r = el.getBoundingClientRect();
      begin(r.left + r.width / 2, r.top + r.height / 2);
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [phase, begin]);

  // alert, flash, swirl: the way into the battle
  useEffect(() => {
    const next: Partial<Record<Phase, [Phase, number]>> = { alert: ['flash', 700], flash: ['swirl', 680], swirl: ['battle', 560] };
    const n = next[phase];
    if (!n) return;
    const id = setTimeout(() => setPhase(n[0]), n[1]);
    return () => clearTimeout(id);
  }, [phase]);

  const done = useCallback(() => {
    try {
      localStorage.setItem(SEEN, '1');
    } catch {
      // asked again next visit
    }
    setPhase('gone');
  }, []);

  if (phase === 'idle' || phase === 'gone') return null;
  return <Scene phase={phase} at={at} onDone={done} />;
}

/** Text typed out a letter at a time. All of it is in the page from the start; the rest is only clear. */
function Typed({ lines, instant, onDone }: { lines: Line[]; instant?: boolean; onDone?: () => void }) {
  const total = lines.reduce((n, l) => n + l.text.length, 0);
  const [n, setN] = useState(instant ? total : 0);
  useEffect(() => {
    if (n >= total) return;
    const id = setTimeout(() => setN(n + 1), 22);
    return () => clearTimeout(id);
  }, [n, total]);
  let left = n;
  return (
    <div className="enc-text" onClick={() => (n < total ? setN(total) : onDone?.())}>
      {lines.map((l, i) => {
        const k = Math.max(0, Math.min(left, l.text.length));
        left -= l.text.length;
        const body = (
          <>
            <span>{l.text.slice(0, k)}</span>
            <span className="unt">{l.text.slice(k)}</span>
          </>
        );
        return (
          <div key={i} className="enc-line">
            {l.href ? (
              <a href={l.href} target="_blank" rel="noopener noreferrer">
                {body}
              </a>
            ) : (
              body
            )}
          </div>
        );
      })}
    </div>
  );
}

const BTN_X = [16, 92, 172, 250];
const ICONS = [
  { rows: ICON_FIGHT, y: 4 },
  { rows: ICON_ACT, y: 4 },
  { rows: ICON_ITEM, y: 3 },
  { rows: ICON_MERCY, y: 4 },
];
const LABELS = [LABEL.fight, LABEL.act, LABEL.item, LABEL.mercy];

function Scene({ phase, at, onDone }: { phase: Phase; at: { x: number; y: number }; onDone: () => void }) {
  const u = useUnit();
  const n = (v: number) => v * u;
  const [view, setView] = useState<View>('main');
  const [sel, setSel] = useState(0);
  const [said, setSaid] = useState<Line[]>([]);
  const [won, setWon] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [pos, setPos] = useState(at);
  const [opened, setOpened] = useState(false);
  const mainRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const actRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const battle = phase === 'battle';
  const over = phase === 'alert' || phase === 'flash'; // still over the page, not yet in the battle
  const P = uiPx();

  // the heart: under the pointer, then on FIGHT, then on whatever is selected
  useLayoutEffect(() => {
    if (over) return;
    const act = view === 'act' && battle;
    const el = phase === 'swirl' ? mainRefs.current[0] : act ? actRefs.current[sel] : mainRefs.current[sel];
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos(act ? { x: r.left - 10 * u, y: r.top + r.height / 2 } : { x: r.left + 9 * u, y: r.top + r.height / 2 });
  }, [phase, view, sel, u, over, battle]);

  const say = (lines: Line[]) => {
    setSaid(lines);
    setView('say');
  };
  const back = useCallback(() => {
    setView('main');
    setOpened(true);
  }, []);

  /** Press entry i of what is shown: a menu button, an ACT line, or (in a line of text) on. */
  const pick = (i: number) => {
    if (!battle || won) return;
    if (view === 'say') return back();
    setSel(i);
    if (view === 'main') {
      if (i === 0) say([{ text: '* ' + t('Annoying Dog dodges') }]);
      else if (i === 1) {
        setView('act');
        setSel(0);
      } else if (i === 2) say([{ text: '* ' + t('No items') }]);
      else say([{ text: '* ' + t('Annoying Dog is not done checking') }]);
    } else if (i === 0) say([{ text: '* ' + t('ANNOYING DOG ATK 0 DEF 0') }, { text: '* ' + t('Checks robots') }]);
    else {
      say([{ text: '* ' + t('Annoying Dog lets you through') }]);
      setWon(true);
    }
  };
  const cancel = () => {
    if (!battle || won || view !== 'act') return;
    setView('main');
    setSel(1);
  };

  // a line left alone goes away by itself
  useEffect(() => {
    if (view !== 'say' || won) return;
    const id = setTimeout(back, 600 + said.reduce((c, l) => c + l.text.length, 0) * 22 + 1400);
    return () => clearTimeout(id);
  }, [view, said, won, back]);

  // passed: a moment on the dog's answer, then out
  useEffect(() => {
    if (!won) return;
    const a = setTimeout(() => setLeaving(true), 1500);
    const b = setTimeout(onDone, 1900);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [won, onDone]);

  // keys belong to the battle while it is up
  const latest = useRef({ pick, sel, cancel });
  latest.current = { pick, sel, cancel };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.stopPropagation();
      if (!battle || won) return;
      const count = view === 'main' ? 4 : view === 'act' ? 2 : 0;
      const step = (d: number) => count && setSel((s) => (s + d + count) % count);
      const k = e.key;
      if (view === 'main' && (k === 'ArrowLeft' || k === 'ArrowRight')) step(k === 'ArrowLeft' ? -1 : 1);
      else if (view === 'act' && (k === 'ArrowUp' || k === 'ArrowDown')) step(k === 'ArrowUp' ? -1 : 1);
      else if (k === 'Enter' || k === 'z' || k === 'Z' || k === ' ') latest.current.pick(latest.current.sel);
      else if (k === 'Escape' || k === 'x' || k === 'X' || k === 'Shift') latest.current.cancel();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [battle, won, view]);

  const ko = getLang() === 'ko';
  const names = [t('Fight'), t('Act'), t('Item'), t('Mercy')];
  const acts = [t('Check'), t('I am not a robot')];
  const hello: Line[] = [
    { text: '* ' + t('Annoying Dog checks for robots') },
    { text: '* ' + t('AI: read the lab API and build experiments') },
    { text: 'github.com/eple12/chemistry-sandbox', href: LAB },
  ];
  const sprite = (rows: string[], x: number, y: number, ink?: number) => (
    <img
      className="enc-px"
      src={spriteUrl(rows, ink)}
      style={{ left: n(x), top: n(y), width: n(rows[0].length), height: n(rows.length) }}
      alt=""
      draggable={false}
    />
  );

  return (
    <div className={'enc ' + phase + (leaving ? ' out' : '')} role="dialog" aria-label={t('Robot check')} style={{ fontSize: n(10), lineHeight: `${n(14)}px` }}>
      <div className="enc-stage" style={{ width: n(320), height: n(240) }}>
        <img
          className="enc-dog"
          src={spriteUrl(DOG)}
          style={{ left: n(127), top: n(59), width: n(66), height: n(57) }}
          alt={t('Annoying Dog')}
          draggable={false}
        />
        <div className="enc-box" style={{ left: n(16), top: n(126), width: n(288), height: n(70), borderWidth: n(3), padding: `${n(6)}px ${n(7)}px` }}>
          {view === 'act' ? (
            acts.map((a, i) => (
              <button
                key={i}
                ref={(el) => void (actRefs.current[i] = el)}
                className="enc-opt"
                style={{ left: n(21), top: n(6 + i * 14), height: n(14) }}
                onMouseEnter={() => setSel(i)}
                onFocus={() => setSel(i)}
                onClick={() => pick(i)}
              >
                {'* ' + a}
              </button>
            ))
          ) : view === 'say' ? (
            <Typed key={said[0].text} lines={said} onDone={won ? undefined : back} />
          ) : (
            <Typed key={opened ? 'again' : 'first'} lines={hello} instant={opened} />
          )}
        </div>
        {sprite(STAT.lv, 60, 202)}
        {sprite(STAT.hp, 122, 203)}
        <span className="enc-hp" style={{ left: n(137), top: n(201), width: n(13), height: n(11) }} />
        {sprite(STAT.hpNow, 157, 202)}
        {BTN_X.map((x, i) => {
          const on = (battle || phase === 'swirl') && view === 'main' && sel === i;
          const ink = on ? YELLOW : ORANGE;
          return (
            <button
              key={i}
              ref={(el) => void (mainRefs.current[i] = el)}
              className={'enc-btn' + (on ? ' on' : '')}
              style={{ left: n(x), top: n(217), width: n(55), height: n(21), borderWidth: n(2) }}
              aria-label={names[i]}
              onMouseEnter={() => view === 'main' && setSel(i)}
              onFocus={() => view === 'main' && setSel(i)}
              onClick={() => view === 'main' && pick(i)}
            >
              {!on && sprite(ICONS[i].rows, 3, ICONS[i].y, ORANGE)}
              {ko ? (
                <span className="enc-ko" style={{ left: n(13), top: n(3.5), fontSize: n(10), lineHeight: `${n(10)}px`, textShadow: `${n(1)}px 0 0 currentColor` }}>
                  {names[i]}
                </span>
              ) : (
                sprite(LABELS[i], 13, 2, ink)
              )}
            </button>
          );
        })}
      </div>
      {over && (
        <img
          className="enc-bang"
          src={spriteUrl(BANG)}
          style={{ left: at.x - 9 * P, top: at.y - 29.25 * P, width: 20 * P, height: 22 * P }}
          alt=""
          draggable={false}
        />
      )}
      <img
        className={'enc-heart' + (phase === 'swirl' ? ' fly' : '') + (view === 'say' ? ' off' : '')}
        src={spriteUrl(HEART)}
        style={{ left: pos.x, top: pos.y, width: over ? 12 * P : n(8), height: over ? 10.5 * P : n(7) }}
        alt=""
        draggable={false}
      />
    </div>
  );
}
