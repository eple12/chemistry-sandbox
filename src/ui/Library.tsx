import { useEffect, useMemo, useState } from 'react';
import { t } from '../i18n';
import { css } from '../art/color';
import { pixelsUrl } from '../art/icons';
import { KINDS, variantOf, type Kind } from '../apparatus/registry';
import { renderThumb } from '../board/render';
import { REAGENT, REAGENTS, type Reagent } from '../chem/reagents';
import { reagentId } from '../chem/substances';
import { store, useStore } from '../model/store';
import { Formula } from './Formula';
import { IconButton, SearchBox } from './parts';
import { compact, setSheet, useSheet } from './layout';
import { SheetClose } from './Compact';

const THUMB = 40;

type SpawnArg = NonNullable<Parameters<typeof store.set>[0]['spawn']>;

/** A mouse drags the item out, or clicks it and then the bench; a finger taps it, then taps the bench
 *  (a drag would scroll the list). */
function grab(item: SpawnArg) {
  let finger = false;
  let from = { x: 0, y: 0 };
  return {
    onPointerDown: (e: React.PointerEvent) => {
      finger = e.pointerType !== 'mouse';
      from = { x: e.clientX, y: e.clientY };
      if (finger || e.button !== 0) return;
      e.preventDefault();
      store.set({ spawn: item, selection: [], popover: null, linkFrom: null });
      document.body.classList.add('dragging');
      if (!compact()) return;
      // the sheet makes way once the mouse drags off; a press that stays put is a click, which needs the item there
      const start = from;
      const move = (ev: PointerEvent) => {
        if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) <= 4) return;
        setSheet(null);
        done();
      };
      const done = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', done);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', done);
    },
    onClick: (e: React.MouseEvent) => {
      // a mouse that let go where it pressed meant a click, not a drag
      if (!finger && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4) return;
      document.body.classList.remove('dragging');
      store.set({ spawn: { ...item, armed: true }, selection: [], popover: null, linkFrom: null });
      if (compact()) setSheet(null);
    },
  };
}

function ApparatusItem({ k }: { k: Kind }) {
  const pick = useStore((s) => s.pick[k.id]);
  const url = useMemo(() => {
    const r = renderThumb(k.id, pick, THUMB);
    return pixelsUrl(r.w, r.h, r.data);
  }, [k.id, pick]);
  return (
    <div className="item" {...grab({ item: { type: 'apparatus', kind: k.id, variant: pick }, at: null, valid: false, target: null })}>
      <img className="thumb" src={url} alt="" draggable={false} />
      <div className="itext">
        <span>{t(k.name)}</span>
        {k.variants.length > 1 ? (
          <div className="chips">
            {k.variants.map((v) => (
              <button
                key={v.id}
                className={'chip' + (v.id === pick ? ' on' : '')}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  // a size chip only picks the size, it does not pick up the item
                  e.stopPropagation();
                  store.set({ pick: { ...store.get().pick, [k.id]: v.id } });
                }}
              >
                {v.nominal ?? t(v.label)}
              </button>
            ))}
          </div>
        ) : (
          <span className="dim">{t(variantOf(k.id, pick).label)}</span>
        )}
      </div>
    </div>
  );
}

function ReagentItem({ r }: { r: Reagent }) {
  return (
    <div className="ritem" {...grab({ item: { type: 'reagent', id: r.id }, at: null, valid: false, target: null })}>
      {/* a gas: an open square in its colour */}
      <span className={'swatch' + (r.gas ? ' gas' : '')} style={r.gas ? { color: css(r.swatch) } : { background: css(r.swatch) }} />
      {r.group === 'Mine' ? <span className="clamp">{r.name}</span> : <Formula text={t(r.label)} />}
    </div>
  );
}

/** The user's own substances, first on the shelf, with the way into the substance editor. */
function MineGroup() {
  const list = useStore((s) => s.exp.substances);
  const edit = () => store.set({ subsEditor: true });
  return (
    <div>
      <div className="sub subhead">
        <span>{t('My substances')}</span>
        {!!list?.length && <IconButton icon="pencil" tip={t('Edit substances')} onClick={edit} />}
      </div>
      {list?.map((s) => {
        const r = REAGENT[reagentId(s.id)];
        return r ? <ReagentItem key={s.id} r={r} /> : null;
      })}
      {!list?.length && (
        <div className="ritem add" onClick={edit}>
          <span className="swatch none" />
          <span>{t('New substance')}</span>
        </div>
      )}
    </div>
  );
}

/** Loose matching for the shelf search: no case, no spaces, so "cuso4" finds "CuSO4 0.5 M". */
const squash = (s: string) => s.toLowerCase().replace(/[\s.()]/g, '');
const matches = (q: string, ...texts: string[]) => texts.some((x) => squash(x).includes(q));

export function Library() {
  const tab = useStore((s) => s.libraryTab);
  const sheet = useSheet();
  const [query, setQuery] = useState('');
  const q = squash(query);
  // a new shelf starts with everything on it
  useEffect(() => setQuery(''), [tab]);
  const groups = useMemo(() => {
    const g = new Map<string, Kind[]>();
    for (const k of KINDS) {
      if (q && !matches(q, k.name, t(k.name), k.group, t(k.group))) continue;
      g.set(k.group, [...(g.get(k.group) ?? []), k]);
    }
    return [...g];
  }, [q]);
  const rgroups = useMemo(() => {
    const g = new Map<string, Reagent[]>();
    for (const r of REAGENTS) {
      if (q && !matches(q, r.label, t(r.label), r.name, t(r.name), t(r.group))) continue;
      g.set(r.group, [...(g.get(r.group) ?? []), r]);
    }
    // liquids first: water is the one reached for most
    return [...(q ? ['Mine'] : []), 'Liquids', 'Solutions', 'Solids', 'Gases', 'Indicators'].filter((k) => g.has(k)).map((k) => [k, g.get(k)!] as const);
  }, [q]);
  const empty = tab === 'Apparatus' ? !groups.length : !rgroups.length;
  return (
    <aside className={'panel left' + (sheet === 'library' ? ' open' : '')}>
      <div className="tabs">
        {(['Apparatus', 'Chemicals'] as const).map((name) => (
          <button key={name} className={'tab' + (name === tab ? ' on' : '')} onClick={() => store.set({ libraryTab: name })}>
            {t(name)}
          </button>
        ))}
        <SheetClose />
      </div>
      <div className="lfind" onKeyDown={(e) => e.key === 'Escape' && setQuery('')}>
        <SearchBox value={query} onChange={setQuery} placeholder={tab === 'Apparatus' ? t('Find apparatus') : t('Find a chemical')} />
      </div>
      <div className="list">
        {tab === 'Apparatus'
          ? groups.map(([g, ks]) => (
              <div key={g}>
                <div className="sub">{t(g)}</div>
                {ks.map((k) => (
                  <ApparatusItem key={k.id} k={k} />
                ))}
              </div>
            ))
          : [
              !q && <MineGroup key="mine" />,
              ...rgroups.map(([g, rs]) => (
                <div key={g}>
                  <div className="sub">{g === 'Mine' ? t('My substances') : t(g)}</div>
                  {rs.map((r) => (
                    <ReagentItem key={r.id} r={r} />
                  ))}
                </div>
              )),
            ]}
        {q && empty && <div className="sub">{t('Nothing found')}</div>}
      </div>
    </aside>
  );
}
