// Substance editor: molecular compounds the user defines, saved with the experiment and offered on the shelf.
import { useEffect, useState } from 'react';
import { css } from '../art/color';
import { blankSubstance, freshSubstanceId as freshId, gasRho, molarMass, PRESETS, reagentId, type CustomSubstance } from '../chem/substances';
import { t } from '../i18n';
import { store, useStore } from '../model/store';
import type { Experiment } from '../sim/timeline';
import { NumField } from './Inspector';
import { IconButton } from './parts';

const COLORS = [0xf4f4f0, 0xe8e0c8, 0xf0d84a, 0xf09a3a, 0xd8483a, 0xc04890, 0x8a58c8, 0x3a78d0, 0x3aa8a0, 0x58b048, 0x8a6a48, 0x2a2624];

/** How many add steps use a substance. */
const usesOf = (exp: Experiment, id: number) =>
  exp.scenes.reduce((n, s) => n + s.ops.filter((o) => o.type === 'add' && o.reagent === reagentId(id)).length, 0);

function TextField({ value, onCommit, placeholder }: { value: string; onCommit: (v: string) => void; placeholder?: string }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <input
      className="num wide name-in"
      value={draft}
      placeholder={placeholder}
      spellCheck={false}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft.trim() !== value && onCommit(draft.trim())}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          setDraft(value);
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );
}

function Choice<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="chips">
      {options.map(([v, label]) => (
        <button key={v} className={'chip' + (v === value ? ' on' : '')} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

function Editor({ s, update }: { s: CustomSubstance; update: (s: CustomSubstance) => void }) {
  const fromFormula = molarMass(s.formula);
  const dissolves = s.state === 'l' && s.miscible ? 'any' : s.solubility === null ? 'no' : 'yes';
  return (
    <div className="editor">
      <div className="row">
        <span className="label">{t('Name')}</span>
        <TextField value={s.name} onCommit={(name) => name && update({ ...s, name })} />
      </div>
      <div className="row">
        <span className="label">{t('Formula')}</span>
        <TextField
          value={s.formula}
          placeholder="C6H12O6"
          onCommit={(formula) => {
            const M = molarMass(formula);
            update({ ...s, formula, ...(M ? { M, ...(s.state === 'g' ? { rho: gasRho(M) } : {}) } : {}) });
          }}
        />
      </div>
      {s.formula && !fromFormula && <div className="row warn">{t('Formula not recognised')}</div>}
      <div className="row">
        <span className="label">{t('Molar mass')}</span>
        <NumField value={s.M} onCommit={(M) => M > 0 && update({ ...s, M, ...(s.state === 'g' ? { rho: gasRho(M) } : {}) })} />
        <span className="unit">g/mol</span>
      </div>
      <div className="sub">{t('Pure substance')}</div>
      <div className="row">
        <span className="label">{t('State')}</span>
        <Choice
          value={s.state}
          options={[
            ['s', t('Solid')],
            ['l', t('Liquid')],
            ['g', t('Gas')],
          ]}
          onChange={(state) =>
            update({
              ...s,
              state,
              miscible: state === 'l' && s.miscible,
              // a gas weighs what its molar mass says; leaving gas, a solid or liquid starts from water's density
              rho: state === 'g' ? gasRho(s.M) : s.state === 'g' ? 1 : s.rho,
            })
          }
        />
      </div>
      {s.state !== 'g' && (
        <div className="row">
          <span className="label">{t('Density')}</span>
          <NumField value={s.rho} onCommit={(rho) => rho > 0 && update({ ...s, rho })} />
          <span className="unit">g/mL</span>
        </div>
      )}
      <div className="row">
        <span className="label">{t('Colour')}</span>
        <div className="swatches">
          {COLORS.map((c) => (
            <button key={c} className={'sw' + (c === s.color ? ' on' : '')} style={{ background: css(c) }} aria-label={css(c)} onClick={() => update({ ...s, color: c })} />
          ))}
        </div>
      </div>
      <div className="sub">{t('In water')}</div>
      <div className="row">
        <span className="label">{t('Dissolves')}</span>
        <Choice
          value={dissolves}
          options={[
            ...(s.state === 'l' ? ([['any', t('Mixes fully')]] as ['any', string][]) : []),
            ['yes', t('Up to a limit')],
            ['no', t('Does not dissolve')],
          ]}
          onChange={(v) =>
            update({
              ...s,
              miscible: v === 'any',
              solubility: v === 'no' ? null : v === 'yes' ? (s.solubility ?? 10) : s.solubility,
            })
          }
        />
      </div>
      {dissolves === 'yes' && (
        <div className="row">
          <span className="label">{t('Solubility')}</span>
          <NumField value={s.solubility ?? 0} onCommit={(v) => v >= 0 && update({ ...s, solubility: v })} />
          <span className="unit">{t('g per 100 g water')}</span>
        </div>
      )}
      {dissolves !== 'no' && (
        <div className="row">
          <span className="label">{t('Heat of solution')}</span>
          <NumField signed value={s.dHsol} onCommit={(dHsol) => update({ ...s, dHsol })} />
          <span className="unit">kJ/mol</span>
        </div>
      )}
      {dissolves !== 'no' && (
        <div className="row">
          <span className="label">{t('Specific rotation')}</span>
          <NumField signed value={s.rotation ?? 0} onCommit={(r) => update({ ...s, rotation: r || undefined })} />
          <span className="unit">°</span>
        </div>
      )}
      <div className="sub">{t('Reactions')}</div>
      <div className="row">
        <span className="label">ΔHf°</span>
        <NumField signed wide value={s.dHf} onCommit={(dHf) => update({ ...s, dHf })} />
        <span className="unit">kJ/mol</span>
      </div>
    </div>
  );
}

export function Substances() {
  const open = useStore((s) => s.subsEditor);
  const exp = useStore((s) => s.exp);
  const list = exp.substances ?? [];
  const [sel, setSel] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && store.set({ subsEditor: false });
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);
  useEffect(() => setAsking(false), [sel]);
  if (!open) return null;
  const cur = list.find((s) => s.id === sel) ?? list[0] ?? null;
  const save = (next: CustomSubstance[]) => store.setSubstances(next);
  const update = (s: CustomSubstance) => save(list.map((x) => (x.id === s.id ? s : x)));
  const add = (base: Omit<CustomSubstance, 'id'>) => {
    const id = freshId(exp);
    save([...list, { ...base, id, name: base.name || t('Substance {n}', { n: id }) }]);
    setSel(id);
  };
  const uses = cur ? usesOf(exp, cur.id) : 0;
  const remove = () => {
    if (!cur) return;
    if (uses && !asking) return setAsking(true);
    save(list.filter((x) => x.id !== cur.id));
    setSel(null);
  };
  const close = () => store.set({ subsEditor: false });
  return (
    <div className="shade" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="dialog">
        <div className="dhead">
          <span>{t('My substances')}</span>
          <div className="spacer" />
          <IconButton icon="close" tip={t('Close  Esc')} onClick={close} />
        </div>
        <div className="dbody">
          <div className="rlist">
            {list.map((s) => (
              <div key={s.id} className={'ritem2' + (cur?.id === s.id ? ' on' : '')} onClick={() => setSel(s.id)}>
                <span className={'swatch' + (s.state === 'g' ? ' gas' : '')} style={s.state === 'g' ? { color: css(s.color) } : { background: css(s.color) }} />
                <span className="name">{s.name}</span>
              </div>
            ))}
            {!list.length && <div className="row dim">{t('No substances')}</div>}
            <div className="rbtns">
              <button className="tbtn" onClick={() => add(blankSubstance())}>
                {t('New substance')}
              </button>
              {cur && (
                <button className={'tbtn' + (asking ? ' danger' : '')} onClick={remove}>
                  {asking ? t('Delete with {n} steps', { n: uses }) : t('Delete')}
                </button>
              )}
            </div>
            <div className="sub">{t('Start from')}</div>
            <div className="rbtns">
              {PRESETS.map((p) => (
                <button
                  key={p.key}
                  className="tbtn"
                  onClick={() => {
                    const base = p.make();
                    add({ ...base, name: t(base.name) });
                  }}
                >
                  {t(p.key)}
                </button>
              ))}
            </div>
          </div>
          {cur ? <Editor key={cur.id} s={cur} update={update} /> : <div className="editor" />}
        </div>
      </div>
    </div>
  );
}
