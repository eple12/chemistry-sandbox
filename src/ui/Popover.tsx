import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { REAGENT } from '../chem/reagents';
import { confirmPopover } from '../model/actions';
import { labelOf } from '../model/labels';
import { store, useStore } from '../model/store';
import { Formula } from './Formula';

const TITLE = { add: 'Add', pour: 'Pour', draw: 'Draw', dispense: 'Dispense' } as const;
const unitName = (u: string) => (u === 'drops' ? t('drops') : u);

/** Amount prompt after a drop: reagent into a vessel, vessel into vessel, pipette in or out. */
export function Popover() {
  const p = useStore((s) => s.popover);
  const exp = useStore((s) => s.exp);
  const [draft, setDraft] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!p) return;
    setDraft(String(p.amount));
    requestAnimationFrame(() => input.current?.select());
  }, [p]);
  if (!p) return null;

  const r = p.reagent ? REAGENT[p.reagent] : null;
  const unit = r ? r.unit : 'mL';
  const ok = () => {
    const v = parseFloat(draft);
    confirmPopover(Number.isFinite(v) ? Math.min(v, p.max ?? v) : 0);
  };
  const cancel = () => store.set({ popover: null });
  // keep it on screen
  const x = Math.min(p.x + 12, window.innerWidth - 260);
  const y = Math.min(p.y + 12, window.innerHeight - 140);

  return (
    <div className="pop" style={{ left: x, top: y }} onPointerDown={(e) => e.stopPropagation()}>
      <div className="row strong">
        <span>{t(TITLE[p.mode])}</span>
        {r && <Formula text={t(r.label)} />}
      </div>
      <div className="row dim">
        {p.mode === 'add' && <span>{t('Into {x}', { x: labelOf(exp, p.to) })}</span>}
        {p.mode === 'pour' && <span>{t('{a} into {b}', { a: labelOf(exp, p.from!), b: labelOf(exp, p.to) })}</span>}
        {p.mode === 'draw' && <span>{t('From {x}', { x: labelOf(exp, p.to) })}</span>}
        {p.mode === 'dispense' && <span>{t('Into {x}', { x: labelOf(exp, p.to) })}</span>}
      </div>
      <div className="row">
        <input
          ref={input}
          className="num wide"
          value={draft}
          spellCheck={false}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') ok();
            if (e.key === 'Escape') cancel();
          }}
        />
        <span className="unit">{unitName(unit)}</span>
        {p.max !== undefined && unit === 'mL' && (
          <button className="chip" onClick={() => setDraft(String(p.max))}>
            {t('Max {n}', { n: p.max })}
          </button>
        )}
      </div>
      <div className="row end">
        <button className="tbtn" onClick={cancel}>
          {t('Cancel')}
        </button>
        <button className="tbtn primary" onClick={ok}>
          {t(TITLE[p.mode])}
        </button>
      </div>
    </div>
  );
}
