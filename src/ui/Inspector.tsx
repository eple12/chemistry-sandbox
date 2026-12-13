import { did } from '../model/tour';
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { describeParts, opTarget } from '../model/describe';
import { SheetClose } from './Compact';
import { coarse, useSheet } from './layout';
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
import {
  balanceText,
  buretteReading,
  holds,
  popAtm,
  POP_RANGE,
  pressureAtm,
  probeReading,
  sealed,
  tubeOut,
  type Obj,
  type Op,
  type World,
} from '../sim/world';
import { brix, instrumentReading, sampleOf, WAVE_DEFAULT, WAVE_MAX, WAVE_MIN } from '../sim/instruments';
import { Spectrum } from './Spectrum';
import { Formula } from './Formula';
import { clock, ConfirmButton, Icon, IconButton } from './parts';
import { t } from '../i18n';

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

export function NumField({
  value,
  onCommit,
  wide,
  signed,
}: {
  value: number;
  onCommit: (v: number) => void;
  wide?: boolean;
  signed?: boolean;
}) {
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

/** Open or stoppered: two chips, the one in force lit. Read only when viewing. */
function StopperRow({ w, o }: { w: World; o: Obj }) {
  const viewing = useStore((s) => !!s.viewer);
  const closed = sealed(o);
  const pick = (on: boolean) => on !== closed && setValue(o.id, 'stopper', on ? 1 : 0);
  // a tube leading out goes through a stopper of its own
  if (tubeOut(w, o))
    return (
      <Row label={t('Stopper')}>
        <span className="val wide">{t('Tube stopper')}</span>
      </Row>
    );
  return (
    <>
      <Row label={t('Stopper')}>
        {viewing ? (
          <span className="val wide">{t(closed ? 'Closed' : 'Open')}</span>
        ) : (
          <span className="pair">
            <button className={'chip' + (!closed ? ' on' : '')} onClick={() => pick(false)}>
              {t('Open')}
            </button>
            <button className={'chip' + (closed ? ' on' : '')} onClick={() => pick(true)}>
              {t('Closed')}
            </button>
          </span>
        )}
      </Row>
      {closed && (
        <Row label={t('Pressure limit')}>
          {viewing ? (
            <span className="val">{popAtm(o)}</span>
          ) : (
            <NumField
              value={popAtm(o)}
              onCommit={(x) => setValue(o.id, 'popAtm', Math.round(Math.max(POP_RANGE[0], Math.min(POP_RANGE[1], x)) * 10) / 10)}
            />
          )}
          <span className="unit">atm</span>
        </Row>
      )}
    </>
  );
}

function Contents({ w, o, mix }: { w: World; o: Obj; mix: Mixture }) {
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
      {holds(w, o) && (
        <Row label={t('Pressure')}>
          <Val v={pressureAtm(w, o).toFixed(2)} unit="atm" />
        </Row>
      )}
      {holds(w, o) && pressureAtm(w, o) > popAtm(o) * 0.9 && <div className="row warn">{t('Stopper about to blow out')}</div>}
      {o.popped !== undefined && !sealed(o) && <div className="row warn">{t('Stopper blown out at {t}', { t: clock(o.popped) })}</div>}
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
              {COMPONENTS[k]?.label ? (
                <span>{PHASES[k + ':p']?.name ?? GASES[k]?.name ?? COMPONENTS[k].label}</span>
              ) : (
                <Formula text={t(k)} />
              )}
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
            <span className="name">{k.startsWith('my:') && d ? <span>{d.name}</span> : <Formula text={d?.formula ?? k} />}</span>
            <Val v={g < 0.01 ? (g * 1000).toFixed(1) : g.toFixed(2)} unit={g < 0.01 ? 'mg' : 'g'} />
          </div>
        );
      })}
      <GasRows title={t('Gas inside')} list={Object.entries(o.head ?? {}).filter(([, n]) => n > 1e-6)} />
      <GasRows title={t('Gas released')} list={gas} />
    </>
  );
}

function GasRows({ title, list }: { title: string; list: readonly (readonly [string, number])[] }) {
  if (!list.length) return null;
  return (
    <>
      <div className="sub">{title}</div>
      {list.map(([k, n]) => (
        <div className="row" key={k}>
          <span className="name">{GASES[k]?.name ? <span>{GASES[k].name}</span> : <Formula text={k} />}</span>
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
        <button
          className={'tbtn' + (linkFrom === o.id ? ' on' : '')}
          onClick={() => store.set({ linkFrom: linkFrom === o.id ? null : o.id })}
        >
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
          <NumField
            value={o.set.wavelength ?? WAVE_DEFAULT}
            onCommit={(x) => setValue(o.id, 'wavelength', Math.round(Math.max(WAVE_MIN, Math.min(WAVE_MAX, x))))}
          />
          <span className="unit">nm</span>
        </Row>
      )}
      <Row label={t('Reading')}>
        {o.kind === 'spectro' && rd?.value != null ? (
          <Val v={rd.value.toFixed(3)} unit="A" />
        ) : (
          <span className="val wide">{rd ? t(rd.text) : '--'}</span>
        )}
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
          {sample && liquidML(sample.mix) >= 0.5 && (
            <Spectrum mix={sample.mix} path={sample.pathCm} blank={o.set.tare ?? 0} nm={o.set.wavelength ?? WAVE_DEFAULT} />
          )}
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
        {size && <span className="dim size">{size}</span>}
        <NameTagToggle id={o.id} exp={exp} />
        {o.mix && <ContentTagToggle id={o.id} exp={exp} />}
      </div>
      {host && (
        <Row label={t('On')}>
          <span className="name">{labelOf(exp, host.id)}</span>
        </Row>
      )}
      {/* what the glass weighs belongs with the vessel itself, not under its tubes */}
      {v.glass ? (
        <Row label={t('Glass')}>
          <Val v={String(v.glass)} unit="g" />
        </Row>
      ) : null}
      {k.stoppable && <StopperRow w={w} o={o} />}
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
            <NumField
              value={o.set.heat ?? 0}
              onCommit={(x) => setValue(o.id, 'heat', Math.max(0, Math.min(o.kind === 'mantle' ? 450 : 350, x)))}
            />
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
      {o.mix && <Contents w={w} o={o} mix={o.mix} />}
      {o.mix && liquidML(o.mix) + Object.keys(o.mix.phases).length > 0 && (
        <button className="tbtn" onClick={() => store.record([{ type: 'empty', obj: o.id }])}>
          {t('Empty')}
        </button>
      )}
      <Tubes w={w} o={o} exp={exp} />
    </>
  );
}

// ---- the procedure of the scene ----

const describe = (op: Op, exp: Experiment) => (
  <>
    {describeParts(op, exp, (id) => <ReagentName id={id} />).map((x, i) => (
      <Fragment key={i}>{x}</Fragment>
    ))}
  </>
);

const target = opTarget;

/** The scene's guide: what to do in it, shown on the card over the bench. The card already shows it,
 *  so here it is one line that opens to edit, and the box grows with the text instead of scrolling. */
function GuideField({ si, note }: { si: number; note: string }) {
  const viewing = useStore((s) => !!s.viewer);
  const [draft, setDraft] = useState(note);
  const [editing, setEditing] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setDraft(note), [note, si]);
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    const fit = () => {
      // measured only when shown: in a closed phone sheet scrollHeight is 0
      if (!el.clientWidth) return;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight + 2}px`;
    };
    fit();
    // a sheet that opens, or a panel that changes width, fits it again
    let w = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== w) {
        w = el.clientWidth;
        fit();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [draft, editing, si]);
  if (viewing) return null;
  return (
    <>
      <div className="sub">{t('Guide')}</div>
      {note && !editing ? (
        <button className="guide-peek" onClick={() => setEditing(true)}>
          <span className="fit">{note}</span>
          <Icon name="pencil" />
        </button>
      ) : (
        <textarea
          ref={area}
          className="guide-in"
          value={draft}
          maxLength={600}
          rows={2}
          autoFocus={editing}
          placeholder={t('What to do in this scene')}
          spellCheck={false}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') (e.target as HTMLTextAreaElement).blur();
          }}
          onBlur={() => {
            setEditing(false);
            const n = draft.trim();
            if (n !== (note ?? '').trim()) store.updateScene(si, { note: n || undefined });
          }}
        />
      )}
    </>
  );
}

/** Played through: the scenes in order, the one playing marked; a click goes to its start. */
function SceneList({ exp }: { exp: Experiment }) {
  const si = useStore((s) => s.scene);
  const starts = store.starts();
  return (
    <>
      {exp.scenes.map((sc, i) => (
        <div
          key={sc.id}
          className={'step scene' + (i === si ? ' now' : i > si ? ' later' : '')}
          onClick={() => {
            store.set({ playing: false });
            store.seekWhole(starts[i]);
          }}
        >
          <span className="snum">
            <span>{i + 1}</span>
            <span className="time">{clock(starts[i])}</span>
          </span>
          <span className="what">
            {sc.name}
            {i === si && sc.note && <span className="snote">{sc.note}</span>}
          </span>
        </div>
      ))}
    </>
  );
}

function Procedure({ w, exp }: { w: World; exp: Experiment }) {
  const si = useStore((s) => s.scene);
  const now = useStore((s) => s.playhead);
  const scene = exp.scenes[si];
  const failed = new Set(w.failed);
  return (
    <>
      <GuideField si={si} note={scene.note ?? ''} />
      <div className="sub">{t('Steps')}</div>
      {!scene.ops.length && (
        <div className="row dim">{t(coarse() ? 'Tap apparatus on the shelf, then the bench' : 'Drag apparatus onto the bench')}</div>
      )}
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
          <ConfirmButton
            icon="close"
            tip={t('Delete step')}
            label={t('Delete')}
            onConfirm={() => {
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

export function Inspector() {
  const selection = useStore((s) => s.selection);
  const exp = useStore((s) => s.exp);
  const w = useWorld();
  const sel = selection.map((id) => w.objs[id]).filter(Boolean);
  const sheet = useSheet();
  const whole = useStore((s) => s.whole);
  const scene = useStore((s) => s.scene);
  // picking something folds the scene away; it opens again on request
  const [sceneOpen, setSceneOpen] = useState(false);
  const picked = sel.length > 0;
  useEffect(() => {
    if (picked) setSceneOpen(false);
  }, [picked]);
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
        ) : whole ? (
          <SceneList exp={exp} />
        ) : (
          <Procedure w={w} exp={exp} />
        )}
      </div>
      {/* with something selected, the scene's steps stay below its properties; they fold away */}
      {sel.length > 0 && !whole && (
        <div className={'pane2' + (sceneOpen ? ' open' : '')}>
          <div className="head fold" onClick={() => setSceneOpen(!sceneOpen)}>
            {/* folded, it still says which scene and how much is in it */}
            <span className="ftitle">
              <span className="fit">{exp.scenes[scene].name}</span>
              <span className="dim">
                {t(exp.scenes[scene].ops.length === 1 ? '{n} step' : '{n} steps', { n: exp.scenes[scene].ops.length })}
              </span>
            </span>
            <IconButton
              icon={sceneOpen ? 'minus' : 'plus'}
              tip={sceneOpen ? t('Fold') : t('Show')}
              onClick={() => setSceneOpen(!sceneOpen)}
            />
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
