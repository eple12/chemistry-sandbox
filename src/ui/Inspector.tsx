import { did } from '../model/tour';
import { useEffect, useState, type ReactNode } from 'react';
import { SheetClose } from './Compact';
import { useSheet } from './layout';
import { Num } from './Num';
import { brimML } from '../apparatus/geometry';
import { KIND, variantOf } from '../apparatus/registry';
import { COMPONENTS, GASES, M_WATER, MOLAR_GAS_ML, PHASES } from '../chem/data';
import { liquidML, massG, speciate, type Mixture } from '../chem/mixture';
import { REAGENT } from '../chem/reagents';
import { setValue } from '../model/actions';
import { labelOf, sizeOf } from '../model/labels';
import { store, useStore, useWorld } from '../model/store';
import type { Experiment } from '../sim/timeline';
import { balanceText, buretteReading, probeReading, type Obj, type Op, type World } from '../sim/world';
import { brix, instrumentReading, sampleOf, WAVE_DEFAULT, WAVE_MAX, WAVE_MIN } from '../sim/instruments';
import { Spectrum } from './Spectrum';
import { Formula } from './Formula';
import { clock, IconButton } from './parts';
import { getLang, josa, t } from '../i18n';

/** A reagent in step text: the formula from the shelf, the name of the user's own substances. */
function ReagentName({ id }: { id: string }) {
  const r = REAGENT[id];
  if (id.startsWith('my:')) return <span>{r ? r.name : t('Deleted substance')}</span>;
  return <Formula text={t(r?.label ?? id)} />;
}

/** Turns a number negative or back: a phone's number keypad often has no minus key. */
export function SignButton({ draft, setDraft, onFlip }: { draft: string; setDraft: (d: string) => void; onFlip: (v: number) => void }) {
  return (
    <button
      className="tbtn sign"
      aria-label="±"
      // keep the field's keyboard up
      onPointerDown={(e) => e.preventDefault()}
      onClick={() => {
        const v = parseFloat(draft);
        if (Number.isFinite(v) && v !== 0) onFlip(-v);
        else setDraft(draft.startsWith('-') ? draft.slice(1) : '-' + draft);
      }}
    >
      ±
    </button>
  );
}

export function NumField({ value, onCommit, wide, signed }: { value: number; onCommit: (v: number) => void; wide?: boolean; signed?: boolean }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const v = parseFloat(draft);
    if (Number.isFinite(v) && v !== value) onCommit(v);
    setDraft(String(value));
  };
  const field = (
    <input
      className={'num' + (wide ? ' wide' : '')}
      inputMode="decimal"
      value={draft}
      spellCheck={false}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          setDraft(String(value));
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

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="row">
    <span className="label">{label}</span>
    {children}
  </div>
);

const Val = ({ v, unit }: { v: string; unit?: string }) => (
  <>
    <span className="val">
      <Num text={v} />
    </span>
    {unit && <span className="unit">{unit}</span>}
  </>
);

/** Concentration with a readable unit. */
function conc(c: number): [string, string] {
  if (c >= 0.1) return [c.toFixed(2), 'M'];
  if (c >= 1e-3) return [(c * 1e3).toFixed(1), 'mM'];
  return [(c * 1e6).toFixed(c * 1e6 >= 10 ? 0 : 1), 'µM'];
}

const fix = (v: number, d: number) => (Math.abs(v) < 0.5 * 10 ** -d ? (0).toFixed(d) : v.toFixed(d));

function Contents({ o, mix }: { o: Obj; mix: Mixture }) {
  const mL = liquidML(mix);
  const sp = mL > 0.05 ? speciate(mix) : null;
  const species = sp
    ? Object.entries(sp.c)
        .filter(([k, c]) => c > 2e-6 && k !== 'H+' && k !== 'OH-' && k !== 'H2O')
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
    : [];
  // hide what would show as 0.0 mg
  const phases = Object.entries(mix.phases).filter(([id, p]) => p.n * (PHASES[id]?.M ?? 0) >= 5e-5);
  const gas = Object.entries(mix.gasTotal).filter(([, n]) => n > 1e-6);
  const brim = brimML(o.kind, o.variant);
  return (
    <>
      <Row label={t('Volume')}>
        <Val v={fix(mL, mL < 10 ? 2 : 1)} unit="mL" />
      </Row>
      <Row label={t('Mass')}>
        <Val v={fix(massG(mix), 2)} unit="g" />
      </Row>
      <Row label={t('Temp')}>
        <Val v={(mix.T - 273.15).toFixed(1)} unit="°C" />
      </Row>
      {sp && (
        <Row label="pH">
          <Val v={Math.max(-1, Math.min(15, sp.pH)).toFixed(2)} />
        </Row>
      )}
      {mix.boiling && <div className="row warn">{t('Boiling')}</div>}
      {mix.spilled > 0.05 && <div className="row warn">{t('Spilled {v} mL', { v: mix.spilled.toFixed(1) })}</div>}
      {mL > brim * 0.98 && brim > 0 && !mix.spilled && <div className="row warn">{t('Full')}</div>}
      {mix.water * M_WATER >= 0.005 && (
        <>
          <div className="sub">{t('Solvent')}</div>
          <div className="row">
            <span className="name">{t('Water')}</span>
            <Val v={fix((mix.water * M_WATER) / 0.997, mix.water * M_WATER < 10 ? 2 : 1)} unit="mL" />
          </div>
        </>
      )}
      {species.length > 0 && <div className="sub">{t('Dissolved')}</div>}
      {species.map(([k, c]) => {
        const [v, u] = conc(c);
        return (
          <div className="row" key={k}>
            <span className="name">
              {COMPONENTS[k]?.label ? <span>{PHASES[k + ':p']?.name ?? GASES[k]?.name ?? COMPONENTS[k].label}</span> : <Formula text={t(k)} />}
            </span>
            <Val v={v} unit={u} />
          </div>
        );
      })}
      {phases.length > 0 && <div className="sub">{t('Undissolved')}</div>}
      {phases.map(([k, p]) => {
        const d = PHASES[k];
        const g = p.n * (d?.M ?? 0);
        return (
          <div className="row" key={k}>
            <span className="name">
              {k.startsWith('my:') && d ? <span>{d.name}</span> : <Formula text={d?.formula ?? k} />}
            </span>
            <Val v={g < 0.01 ? (g * 1000).toFixed(1) : g.toFixed(2)} unit={g < 0.01 ? 'mg' : 'g'} />
          </div>
        );
      })}
      {gas.length > 0 && <div className="sub">{t('Gas released')}</div>}
      {gas.map(([k, n]) => (
        <div className="row" key={k}>
          <span className="name">
            {GASES[k]?.name ? <span>{GASES[k].name}</span> : <Formula text={k} />}
          </span>
          <Val v={(n * MOLAR_GAS_ML).toFixed(1)} unit="mL" />
        </div>
      ))}
    </>
  );
}

function Tubes({ w, o, exp }: { w: World; o: Obj; exp: Experiment }) {
  const linkFrom = useStore((s) => s.linkFrom);
  const tubes = Object.values(w.links).filter((l) => l.a === o.id || l.b === o.id);
  const canStart = !!o.mix && KIND[o.kind].role === 'container';
  if (!canStart && !tubes.length && KIND[o.kind].role !== 'syringe') return null;
  return (
    <>
      <div className="sub">{t('Tubes')}</div>
      {tubes.map((l) => (
        <div className="row" key={l.id}>
          <span className="name">{l.a === o.id ? t('To {x}', { x: labelOf(exp, l.b) }) : t('From {x}', { x: labelOf(exp, l.a) })}</span>
          <IconButton icon="close" tip={t('Remove tube')} onClick={() => store.record([{ type: 'unlink', link: l.id }])} />
        </div>
      ))}
      {canStart && (
        <button className={'tbtn' + (linkFrom === o.id ? ' on' : '')} onClick={() => store.set({ linkFrom: linkFrom === o.id ? null : o.id })}>
          {linkFrom === o.id ? t('Pick a vessel') : t('Connect tube')}
        </button>
      )}
    </>
  );
}

function Instrument({ w, o }: { w: World; o: Obj }) {
  const rd = instrumentReading(w, o);
  const sample = sampleOf(w, o);
  return (
    <>
      {o.kind === 'spectro' && (
        <Row label={t('Wavelength')}>
          <NumField value={o.set.wavelength ?? WAVE_DEFAULT} onCommit={(x) => setValue(o.id, 'wavelength', Math.round(Math.max(WAVE_MIN, Math.min(WAVE_MAX, x))))} />
          <span className="unit">nm</span>
        </Row>
      )}
      <Row label={t('Reading')}>
        {o.kind === 'spectro' && rd?.value != null ? <Val v={rd.value.toFixed(3)} unit="A" /> : <span className="val wide">{rd ? t(rd.text) : '--'}</span>}
      </Row>
      {o.kind === 'refractometer' && rd?.value != null && (
        <Row label="Brix">
          <Val v={brix(rd.value).toFixed(1)} unit="%" />
        </Row>
      )}
      {o.kind === 'spectro' && (
        <>
          {rd?.value != null && (
            <Row label="%T">
              <Val v={(100 * 10 ** -rd.value).toFixed(1)} unit="%" />
            </Row>
          )}
          {sample && liquidML(sample.mix) >= 0.5 && <Spectrum mix={sample.mix} path={sample.pathCm} blank={o.set.tare ?? 0} nm={o.set.wavelength ?? WAVE_DEFAULT} />}
          <button className="tbtn" onClick={() => store.record([{ type: 'tare', obj: o.id }])}>
            {t('Blank')}
          </button>
        </>
      )}
    </>
  );
}

function Single({ w, o, exp }: { w: World; o: Obj; exp: Experiment }) {
  const k = KIND[o.kind];
  const v = variantOf(o.kind, o.variant);
  const size = sizeOf(o.kind, o.variant);
  const host = o.on !== null ? w.objs[o.on] : null;
  return (
    <>
      <div className="row strong">
        <ObjectName id={o.id} exp={exp} />
      </div>
      <div className="row">
        {size && <span className="dim">{size}</span>}
        <NameTagToggle id={o.id} exp={exp} />
        {o.mix && <ContentTagToggle id={o.id} exp={exp} />}
      </div>
      {host && (
        <Row label={t('On')}>
          <span className="name">{labelOf(exp, host.id)}</span>
        </Row>
      )}
      {k.role === 'balance' && (
        <>
          <Row label={t('Reading')}>
            <Val v={balanceText(w, o).replace(/ g$/, '')} unit="g" />
          </Row>
          <button className="tbtn" onClick={() => store.record([{ type: 'tare', obj: o.id }])}>
            {t('Tare')}
          </button>
        </>
      )}
      {k.role === 'hotplate' && o.kind === 'icebath' && (
        <Row label={t('Bath')}>
          <Val v="0" unit="°C" />
        </Row>
      )}
      {k.role === 'hotplate' && o.kind === 'bath' && (
        <>
          <Row label={t('Set')}>
            <NumField value={o.set.heat ?? 0} onCommit={(x) => setValue(o.id, 'heat', x <= 0 ? 0 : Math.max(15, Math.min(95, x)))} />
            <span className="unit">°C</span>
          </Row>
          <Row label={t('Bath')}>
            <Val v={(o.plateT - 273.15).toFixed(1)} unit="°C" />
          </Row>
        </>
      )}
      {k.role === 'centrifuge' && (
        <Row label={t('Speed')}>
          <NumField value={o.set.spin ?? 0} onCommit={(x) => setValue(o.id, 'spin', Math.round(Math.max(0, Math.min(6000, x))))} />
          <span className="unit">rpm</span>
        </Row>
      )}
      {k.role === 'instrument' && <Instrument w={w} o={o} />}
      {k.role === 'hotplate' && o.kind !== 'bath' && o.kind !== 'icebath' && (
        <>
          <Row label={t('Heat')}>
            <NumField value={o.set.heat ?? 0} onCommit={(x) => setValue(o.id, 'heat', Math.max(0, Math.min(o.kind === 'mantle' ? 450 : 350, x)))} />
            <span className="unit">°C</span>
          </Row>
          {o.kind === 'hotplate' && (
            <Row label={t('Stir')}>
              <button className={'toggle' + (o.set.stir ? ' on' : '')} onClick={() => setValue(o.id, 'stir', o.set.stir ? 0 : 1)}>
                {o.set.stir ? t('Stir on') : t('Stir off')}
              </button>
            </Row>
          )}
          <Row label={t('Plate')}>
            <Val v={(o.plateT - 273.15).toFixed(0)} unit="°C" />
          </Row>
        </>
      )}
      {k.role === 'burette' && (
        <>
          <Row label={t('Flow')}>
            <NumField value={o.set.valve ?? 0} onCommit={(x) => setValue(o.id, 'valve', Math.max(0, Math.min(2, x)))} />
            <span className="unit">mL/s</span>
          </Row>
          <Row label={t('Read')}>
            <Val v={buretteReading(o).toFixed(2)} unit="mL" />
          </Row>
        </>
      )}
      {k.role === 'syringe' && (
        <>
          <Row label={t('Gas')}>
            <Val v={o.gasML.toFixed(1)} unit="mL" />
          </Row>
          {Object.entries(o.gasBy ?? {})
            .filter(([, v]) => v >= 0.05)
            .sort((a, b) => b[1] - a[1])
            .map(([g, v]) => (
              <div className="row" key={g}>
                <span className="name">{GASES[g]?.name ? <span>{GASES[g].name}</span> : <Formula text={g} />}</span>
                <Val v={v.toFixed(1)} unit="mL" />
              </div>
            ))}
          <button className="tbtn" onClick={() => store.record([{ type: 'empty', obj: o.id }])}>
            {t('Reset')}
          </button>
        </>
      )}
      {k.role === 'probe' && (
        <Row label={t('Reading')}>
          <span className="val wide">{host ? probeReading(w, o) : '--'}</span>
        </Row>
      )}
      {o.mix && <Contents o={o} mix={o.mix} />}
      {o.mix && liquidML(o.mix) + Object.keys(o.mix.phases).length > 0 && (
        <button className="tbtn" onClick={() => store.record([{ type: 'empty', obj: o.id }])}>
          {t('Empty')}
        </button>
      )}
      <Tubes w={w} o={o} exp={exp} />
      {v.glass ? <div className="foot dim">{t('Glass {g} g', { g: v.glass })}</div> : null}
    </>
  );
}

// ---- the procedure of the scene ----

function describeEn(op: Op, exp: Experiment): ReactNode {
  const L = (id: number) => labelOf(exp, id);
  switch (op.type) {
    case 'place':
      return `Place ${L(op.obj)}${op.on !== null ? ' on ' + L(op.on) : ''}`;
    case 'move':
      return op.on !== null ? `Put ${L(op.obj)} on ${L(op.on)}` : `Move ${L(op.obj)}`;
    case 'rotate':
      return `Turn ${L(op.obj)}`;
    case 'remove':
      return `Remove ${L(op.obj)}`;
    case 'set': {
      const names: Record<string, string> = { heat: placedKind(exp, op.obj) === 'bath' ? 'Bath' : 'Heat', stir: 'Stir', valve: 'Flow', spin: 'Spin', wavelength: 'Wavelength' };
      const units: Record<string, string> = { heat: ' °C', valve: ' mL/s', spin: ' rpm', wavelength: ' nm' };
      const v = op.key === 'stir' ? (op.value ? 'on' : 'off') : op.value + (units[op.key] ?? '');
      return `${names[op.key] ?? op.key} ${v}`;
    }
    case 'tare':
      return placedKind(exp, op.obj) === 'spectro' ? `Blank ${L(op.obj)}` : `Tare ${L(op.obj)}`;
    case 'add': {
      const r = REAGENT[op.reagent];
      return (
        <>
          {`Add ${op.amount} ${r?.unit ?? ''} `}
          <ReagentName id={op.reagent} />
          {` to ${L(op.obj)}`}
        </>
      );
    }
    case 'transfer':
      return `${op.mL < 0 ? 'Pour all' : op.mL + ' mL'} ${L(op.from)} to ${L(op.to)}`;
    case 'empty':
      return `Empty ${L(op.obj)}`;
    case 'link':
      return `Tube ${L(op.a)} to ${L(op.b)}`;
    case 'unlink':
      return 'Remove tube';
  }
}

/** The step in Korean: object first, then where it goes, then the action. */
function describeKo(op: Op, exp: Experiment): ReactNode {
  const L = (id: number) => labelOf(exp, id);
  const into = (obj: number, host: number) =>
    KIND[placedKind(exp, obj)]?.role === 'probe'
      ? `${josa(L(obj), '을')} ${L(host)}에 꽂기`
      : `${josa(L(obj), '을')} ${L(host)} 위에 올리기`;
  switch (op.type) {
    case 'place':
      return op.on !== null ? into(op.obj, op.on).replace(/올리기$/, '놓기') : `${L(op.obj)} 놓기`;
    case 'move':
      return op.on !== null ? into(op.obj, op.on) : `${L(op.obj)} 옮기기`;
    case 'rotate':
      return `${L(op.obj)} 돌리기`;
    case 'remove':
      return `${L(op.obj)} 치우기`;
    case 'set': {
      if (op.key === 'stir') return op.value ? '교반 켜기' : '교반 끄기';
      if (op.key === 'heat') return placedKind(exp, op.obj) === 'bath' ? (op.value ? `수조 ${op.value} °C` : '수조 끄기') : `가열 ${op.value} °C`;
      if (op.key === 'spin') return op.value ? `원심분리 ${op.value} rpm` : '원심분리 멈추기';
      if (op.key === 'wavelength') return `파장 ${op.value} nm`;
      if (op.key === 'valve') return `유량 ${op.value} mL/s`;
      return `${op.key} ${op.value}`;
    }
    case 'tare':
      return placedKind(exp, op.obj) === 'spectro' ? `${L(op.obj)} 바탕 보정` : `${L(op.obj)} 영점 맞추기`;
    case 'add': {
      const r = REAGENT[op.reagent];
      const amount = r?.unit === 'drops' ? `${op.amount}방울` : `${op.amount} ${r?.unit ?? ''}`;
      return (
        <>
          {`${L(op.obj)}에 `}
          <ReagentName id={op.reagent} />
          {` ${amount} 넣기`}
        </>
      );
    }
    case 'transfer':
      return op.mL < 0 ? `${josa(L(op.from), '을')} ${L(op.to)}에 모두 붓기` : `${L(op.from)}에서 ${josa(L(op.to), '로')} ${op.mL} mL 옮기기`;
    case 'empty':
      return `${L(op.obj)} 비우기`;
    case 'link':
      return `${L(op.a)}에서 ${josa(L(op.b), '로')} 관 잇기`;
    case 'unlink':
      return '관 빼기';
  }
}

const placedKind = (exp: Experiment, obj: number) => {
  for (const s of exp.scenes) for (const o of s.ops) if (o.type === 'place' && o.obj === obj) return o.kind;
  return '';
};

const describe = (op: Op, exp: Experiment) => (getLang() === 'ko' ? describeKo(op, exp) : describeEn(op, exp));

const target = (op: Op): number | null => ('obj' in op ? op.obj : op.type === 'transfer' ? op.to : null);

function Procedure({ w, exp }: { w: World; exp: Experiment }) {
  const si = useStore((s) => s.scene);
  const now = useStore((s) => s.playhead);
  const scene = exp.scenes[si];
  const failed = new Set(w.failed);
  return (
    <>
      <div className="sub">{t('Steps')}</div>
      {!scene.ops.length && <div className="row dim">{t('Drag apparatus onto the bench')}</div>}
      {scene.ops.map((op, i) => (
        <div
          key={op.id}
          className={'step' + (op.t <= now ? '' : ' later') + (failed.has(op.id) ? ' bad' : '')}
          onClick={() => {
            store.seek(op.t);
            did('step');
            const id = target(op);
            if (id !== null) store.set({ selection: [id] });
          }}
        >
          <span className="snum">
            <span>{t('Step {n}', { n: i + 1 })}</span>
            <span className="time">{clock(op.t)}</span>
          </span>
          <span className="what">{describe(op, exp)}</span>
          <IconButton
            icon="close"
            tip={t('Delete step')}
            onClick={() => {
              const ops = scene.ops.filter((o) => o.id !== op.id);
              store.updateScene(si, { ops });
              did('deleteStep');
            }}
          />
        </div>
      ))}
    </>
  );
}

const SCENE_KEY = 'chem-sandbox:sceneUnderProps';

export function Inspector() {
  const selection = useStore((s) => s.selection);
  const exp = useStore((s) => s.exp);
  const w = useWorld();
  const sel = selection.map((id) => w.objs[id]).filter(Boolean);
  const sheet = useSheet();
  const [sceneOpen, setOpen] = useState(() => localStorage.getItem(SCENE_KEY) !== '0');
  const setSceneOpen = (v: boolean) => {
    setOpen(v);
    try {
      localStorage.setItem(SCENE_KEY, v ? '1' : '0');
    } catch {
      // remembered for this visit only
    }
  };
  return (
    <aside className={'panel right' + (sheet === 'inspector' ? ' open' : '')}>
      <div className="head">
        <span>{sel.length ? t('Properties') : t('Scene')}</span>
        <SheetClose />
      </div>
      <div className="body list">
        {sel.length === 1 ? (
          <Single w={w} o={sel[0]} exp={exp} />
        ) : sel.length > 1 ? (
          <div className="row">{t('{n} selected', { n: sel.length })}</div>
        ) : (
          <Procedure w={w} exp={exp} />
        )}
      </div>
      {/* with something selected, the scene's steps stay below its properties; they fold away */}
      {sel.length > 0 && (
        <div className={'pane2' + (sceneOpen ? ' open' : '')}>
          <div className="head fold" onClick={() => setSceneOpen(!sceneOpen)}>
            <span>{t('Scene')}</span>
            <IconButton icon={sceneOpen ? 'minus' : 'plus'} tip={sceneOpen ? t('Fold') : t('Show')} onClick={() => undefined} />
          </div>
          {sceneOpen && (
            <div className="body list">
              <Procedure w={w} exp={exp} />
            </div>
          )}
        </div>
      )}
    </aside>
  );
}

/** Whether what this vessel holds shows on the bench beside it. */
function ContentTagToggle({ id, exp }: { id: number; exp: Experiment }) {
  const viewing = useStore((s) => !!s.viewer);
  const on = !!exp.contentTags?.includes(id);
  if (viewing) return null;
  return (
    <button className={'chip nametag' + (on ? ' on' : '')} onClick={() => store.toggleContentTag(id)}>
      {t('Contents on bench')}
    </button>
  );
}

/** Whether this object's name shows on the bench beside it. */
function NameTagToggle({ id, exp }: { id: number; exp: Experiment }) {
  const viewing = useStore((s) => !!s.viewer);
  const on = !!exp.nameTags?.includes(id);
  if (viewing) return null;
  return (
    <button className={'chip nametag' + (on ? ' on' : '')} onClick={() => store.toggleNameTag(id)}>
      {t('Name on bench')}
    </button>
  );
}

/** The object's name; the pencil (or a double click) lets it be renamed. Emptied, it goes back to kind and number. */
function ObjectName({ id, exp }: { id: number; exp: Experiment }) {
  const viewing = useStore((s) => !!s.viewer);
  const name = labelOf(exp, id);
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState(name);
  useEffect(() => setEdit(false), [id]);
  if (edit)
    return (
      <input
        className="num name-in objname"
        autoFocus
        maxLength={40}
        value={draft}
        spellCheck={false}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          setEdit(false);
          store.renameObject(id, draft);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') {
            setDraft(name);
            setEdit(false);
          }
        }}
      />
    );
  const start = () => {
    if (viewing) return;
    setDraft(name);
    setEdit(true);
  };
  return (
    <>
      <span className="fit objname" onDoubleClick={start}>
        {name}
      </span>
      {!viewing && <IconButton icon="pencil" tip={t('Rename')} onClick={start} />}
    </>
  );
}
