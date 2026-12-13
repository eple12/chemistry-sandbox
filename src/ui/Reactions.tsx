// Reaction editor: reactions the user writes, saved with the experiment and run in every scene.
import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../i18n';
import { balance, deltaH, kindOf, kOf, labelOfSp, speciesList, type CustomReaction, type Term } from '../chem/custom';
import { store, useStore } from '../model/store';
import { Formula } from './Formula';
import { NumField, SignButton } from './Inspector';
import { IconButton } from './parts';

function SpeciesPicker({ value, onChange, noGas }: { value: string; onChange: (sp: string) => void; noGas?: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);
  const list = speciesList();
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return k ? list.filter((x) => x.label.toLowerCase().includes(k) || x.sp.toLowerCase().includes(k) || !!x.name?.toLowerCase().includes(k)) : list;
  }, [q, list]);
  // a gas can come out of a reaction here, not be taken in
  const groups = noGas ? ['My substances', 'Dissolved', 'Solids', 'Liquids'] : ['My substances', 'Dissolved', 'Solids', 'Liquids', 'Gases'];
  return (
    <div className="picker" ref={box}>
      <button className="pick" onClick={() => setOpen(!open)}>
        {value ? <Formula text={labelOfSp(value)} /> : <span className="dim">{t('Species')}</span>}
      </button>
      {open && (
        <div className="menu">
          <input className="num wide find" autoFocus placeholder={t('Find')} value={q} spellCheck={false} onChange={(e) => setQ(e.target.value)} />
          <div className="mlist">
            {groups.map((g) => {
              const items = shown.filter((x) => x.group === g && !(noGas && x.sp.startsWith('g:')));
              if (!items.length) return null;
              return (
                <div key={g}>
                  <div className="sub">{t(g)}</div>
                  {items.map((x) => (
                    <div
                      key={x.sp}
                      className={'mitem' + (x.sp === value ? ' on' : '')}
                      onClick={() => {
                        onChange(x.sp);
                        setOpen(false);
                        setQ('');
                      }}
                    >
                      <Formula text={x.label} />
                      {x.name && <span className="dim aside">{x.name}</span>}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function Side({ title, terms, onChange, noGas }: { title: string; terms: Term[]; onChange: (t: Term[]) => void; noGas?: boolean }) {
  return (
    <div className="side">
      <div className="sub">{title}</div>
      {terms.map((term, i) => (
        <div className="row" key={i}>
          <NumField value={term.n} onCommit={(n) => onChange(terms.map((x, k) => (k === i ? { ...x, n: Math.max(0.01, n) } : x)))} />
          <SpeciesPicker noGas={noGas} value={term.sp} onChange={(sp) => onChange(terms.map((x, k) => (k === i ? { ...x, sp } : x)))} />
          <IconButton icon="close" tip={t('Remove')} onClick={() => onChange(terms.filter((_, k) => k !== i))} />
        </div>
      ))}
      <button className="tbtn" onClick={() => onChange([...terms, { sp: '', n: 1 }])}>
        {t('Add species')}
      </button>
    </div>
  );
}

const equation = (r: CustomReaction) => {
  const side = (ts: Term[]) =>
    ts
      .filter((t) => t.sp)
      .map((t, i) => (
        <span key={i}>
          {i > 0 && ' + '}
          {t.n !== 1 && `${t.n} `}
          <Formula text={labelOfSp(t.sp)} />
        </span>
      ));
  return (
    <span className="eq">
      {side(r.left)} {'\u2192'} {side(r.right)}
    </span>
  );
};

function Editor({ r, update }: { r: CustomReaction; update: (r: CustomReaction) => void }) {
  const [name, setName] = useState(r.name);
  useEffect(() => setName(r.name), [r.name]);
  const ready = r.left.every((t) => t.sp) && r.right.every((t) => t.sp) && r.left.length > 0 && r.right.length > 0;
  const gasIn = r.left.some((t) => t.sp.startsWith('g:'));
  const b = balance(r);
  const dH = deltaH(r);
  return (
    <div className="editor">
      <div className="row">
        <span className="label">{t('Name')}</span>
        <input
          className="num wide name-in"
          value={name}
          spellCheck={false}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name.trim() && name !== r.name && update({ ...r, name: name.trim() })}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
      </div>
      <div className="sides">
        <Side title={t('Reactants')} noGas terms={r.left} onChange={(left) => update({ ...r, left })} />
        <Side title={t('Products')} terms={r.right} onChange={(right) => update({ ...r, right })} />
      </div>
      <div className="sub">{t('Rate')}</div>
      <div className="row">
        <span className="label">k</span>
        <NumField value={r.k} onCommit={(k) => update({ ...r, k: Math.max(0, k) })} />
        <span className="unit">{t('at 25 °C')}</span>
      </div>
      <div className="row">
        <span className="label">Ea</span>
        <NumField value={r.Ea} onCommit={(Ea) => update({ ...r, Ea: Math.max(0, Ea) })} />
        <span className="unit">kJ/mol</span>
      </div>
      <OrderRows r={r} update={update} />
      <div className="dim note">{rateLaw(r)}</div>
      <div className="sub">{t('Equilibrium')}</div>
      <div className="row">
        <span className="label">ΔG°</span>
        <OptNum signed value={r.dG} placeholder={t('none')} onCommit={(dG) => update(withDG(r, dG))} />
        <span className="unit">kJ/mol</span>
        <span className="unit">{t('at 25 °C')}</span>
      </div>
      {r.dG !== undefined &&
        (r.right.some((x) => kindOf(x.sp) === 'gas') ? (
          <div className="row warn">{t('A gas leaves, so this one does not run back')}</div>
        ) : (
          <>
            <div className="row">
              <span className="label">K</span>
              <span className="val">{fmtK(kOf(r.dG))}</span>
              <span className="unit">{t('at 25 °C')}</span>
            </div>
            <div className="dim note">{t('Runs back at k/K and stops where Q = K')}</div>
          </>
        ))}
      {r.dG === undefined && <div className="dim note">{t('Empty: runs forward only')}</div>}
      {ready && (
        <>
          <div className="sub">{t('Check')}</div>
          <div className="row">{equation(r)}</div>
          <div className="row">
            <span className="label">ΔH</span>
            <span className="val">{dH.toFixed(1)}</span>
            <span className="unit">kJ/mol</span>
          </div>
          {b.mass && b.charge ? (
            <div className="row accent">{t('Balanced')}</div>
          ) : (
            <>
              {!b.mass && <div className="row warn">{t('Mass off by {v} g/mol', { v: b.dm.toFixed(2) })}</div>}
              {!b.charge && <div className="row warn">{t('Charge off by {v}', { v: (b.dq > 0 ? '+' : '') + b.dq })}</div>}
            </>
          )}
          {gasIn && <div className="row warn">{t('Gases can only be products')}</div>}
        </>
      )}
    </div>
  );
}

export function Reactions() {
  const open = useStore((s) => s.editor);
  const list = useStore((s) => s.exp.reactions) ?? [];
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && store.set({ editor: false });
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);
  if (!open) return null;
  const cur = list.find((r) => r.id === sel) ?? list[0] ?? null;
  const save = (next: CustomReaction[]) => store.setReactions(next);
  const update = (r: CustomReaction) => save(list.map((x) => (x.id === r.id ? r : x)));
  const add = () => {
    const id = Math.max(0, ...list.map((r) => r.id)) + 1;
    const r: CustomReaction = { id, name: t('Reaction {n}', { n: id }), on: true, left: [{ sp: '', n: 1 }], right: [{ sp: '', n: 1 }], k: 1, Ea: 50 };
    save([...list, r]);
    setSel(id);
  };
  return (
    <div className="shade" onPointerDown={(e) => e.target === e.currentTarget && store.set({ editor: false })}>
      <div className="dialog">
        <div className="dhead">
          <span>{t('Reactions')}</span>
          <div className="spacer" />
          <IconButton icon="close" tip={t('Close  Esc')} onClick={() => store.set({ editor: false })} />
        </div>
        <div className="dbody">
          <div className="rlist">
            {list.map((r) => (
              <div key={r.id} className={'ritem2' + (cur?.id === r.id ? ' on' : '')} onClick={() => setSel(r.id)}>
                <button
                  className={'check' + (r.on ? ' on' : '')}
                  aria-label={r.on ? t('Turn off') : t('Turn on')}
                  onClick={(e) => {
                    e.stopPropagation();
                    update({ ...r, on: !r.on });
                  }}
                />
                <span className="name">{r.name}</span>
              </div>
            ))}
            {!list.length && <div className="row dim">{t('No reactions')}</div>}
            <div className="rbtns">
              <button className="tbtn" onClick={add}>
                {t('New reaction')}
              </button>
              {cur && (
                <button
                  className="tbtn"
                  onClick={() => {
                    save(list.filter((x) => x.id !== cur.id));
                    setSel(null);
                  }}
                >
                  {t('Delete')}
                </button>
              )}
            </div>
          </div>
          {cur ? <Editor key={cur.id} r={cur} update={update} /> : <div className="editor" />}
        </div>
      </div>
    </div>
  );
}

/** A number that may be left empty: empty means the default, shown greyed in the box. */
function OptNum({ value, placeholder, onCommit, signed }: { value: number | undefined; placeholder: string; onCommit: (v: number | undefined) => void; signed?: boolean }) {
  const show = value === undefined ? '' : String(value);
  const [draft, setDraft] = useState(show);
  useEffect(() => setDraft(show), [show]);
  const commit = () => {
    const raw = draft.trim();
    const v = raw === '' ? undefined : parseFloat(raw);
    if (v === undefined || Number.isFinite(v)) {
      if (v !== value) onCommit(v);
    } else setDraft(show);
  };
  const field = (
    <input
      className="num"
      inputMode="decimal"
      value={draft}
      placeholder={placeholder}
      spellCheck={false}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          setDraft(show);
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );
  if (!signed) return field;
  return (
    <>
      {field}
      <SignButton
        draft={draft}
        setDraft={setDraft}
        onFlip={(v) => {
          setDraft(String(v));
          onCommit(v);
        }}
      />
    </>
  );
}

const withDG = (r: CustomReaction, dG: number | undefined): CustomReaction => {
  const { dG: _, ...rest } = r;
  return dG === undefined ? rest : { ...rest, dG: Math.max(-2000, Math.min(2000, dG)) };
};

const fmtK = (K: number) => (K >= 0.01 && K < 1e4 ? K.toPrecision(3) : K.toExponential(2));

/** Each reactant's order in the rate law; empty is its coefficient. */
function OrderRows({ r, update }: { r: CustomReaction; update: (r: CustomReaction) => void }) {
  const terms = r.left.map((term, i) => ({ term, i })).filter(({ term }) => term.sp && kindOf(term.sp) !== 'water');
  if (!terms.length) return null;
  const set = (i: number, o: number | undefined) =>
    update({
      ...r,
      left: r.left.map((x, k) => {
        if (k !== i) return x;
        const { o: _, ...rest } = x;
        return o === undefined ? rest : { ...rest, o: Math.max(0, Math.min(10, o)) };
      }),
    });
  return (
    <>
      {terms.map(({ term, i }) => (
        <div className="row" key={i}>
          <span className="label">{t('Order')}</span>
          <OptNum value={term.o} placeholder={String(term.n)} onCommit={(o) => set(i, o)} />
          <span className="unit">
            <Formula text={labelOfSp(term.sp)} />
          </span>
        </div>
      ))}
    </>
  );
}

/** The rate law as it stands, orders filled in. */
function rateLaw(r: CustomReaction): string {
  const parts = r.left
    .filter((x) => x.sp && kindOf(x.sp) !== 'water' && kindOf(x.sp) !== 'phase')
    .map((x) => {
      const o = x.o ?? x.n;
      if (o === 0) return '';
      return `[${labelOfSp(x.sp)}]${o === 1 ? '' : '^' + o}`;
    })
    .filter(Boolean);
  return `r = k ${parts.join(' ')}  mol/(L s)`;
}
