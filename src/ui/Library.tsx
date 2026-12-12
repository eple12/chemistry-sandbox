import { useMemo } from 'react';
import { t } from '../i18n';
import { css } from '../art/color';
import { pixelsUrl } from '../art/icons';
import { KINDS, variantOf, type Kind } from '../apparatus/registry';
import { renderThumb } from '../board/render';
import { REAGENT, REAGENTS, type Reagent } from '../chem/reagents';
import { reagentId } from '../chem/substances';
import { store, useStore } from '../model/store';
import { Formula } from './Formula';
import { IconButton } from './parts';

const THUMB = 40;

function startDrag(e: React.PointerEvent, item: Parameters<typeof store.set>[0]['spawn']) {
  if (e.button !== 0) return;
  e.preventDefault();
  store.set({ spawn: item, selection: [], popover: null, linkFrom: null });
  document.body.classList.add('dragging');
}

function ApparatusItem({ k }: { k: Kind }) {
  const pick = useStore((s) => s.pick[k.id]);
  const url = useMemo(() => {
    const r = renderThumb(k.id, pick, THUMB);
    return pixelsUrl(r.w, r.h, r.data);
  }, [k.id, pick]);
  return (
    <div className="item" onPointerDown={(e) => startDrag(e, { item: { type: 'apparatus', kind: k.id, variant: pick }, at: null, valid: false, target: null })}>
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
                onClick={() => store.set({ pick: { ...store.get().pick, [k.id]: v.id } })}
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
    <div className="ritem" onPointerDown={(e) => startDrag(e, { item: { type: 'reagent', id: r.id }, at: null, valid: false, target: null })}>
      <span className="swatch" style={{ background: css(r.swatch) }} />
      {r.group === 'Mine' ? <span>{r.name}</span> : <Formula text={t(r.label)} />}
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

export function Library() {
  const tab = useStore((s) => s.libraryTab);
  const groups = useMemo(() => {
    const g = new Map<string, Kind[]>();
    for (const k of KINDS) g.set(k.group, [...(g.get(k.group) ?? []), k]);
    return [...g];
  }, []);
  const rgroups = useMemo(() => {
    const g = new Map<string, Reagent[]>();
    for (const r of REAGENTS) g.set(r.group, [...(g.get(r.group) ?? []), r]);
    return ['Solutions', 'Liquids', 'Solids', 'Indicators'].filter((k) => g.has(k)).map((k) => [k, g.get(k)!] as const);
  }, []);
  return (
    <aside className="panel left">
      <div className="tabs">
        {(['Apparatus', 'Chemicals'] as const).map((name) => (
          <button key={name} className={'tab' + (name === tab ? ' on' : '')} onClick={() => store.set({ libraryTab: name })}>
            {t(name)}
          </button>
        ))}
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
              <MineGroup key="mine" />,
              ...rgroups.map(([g, rs]) => (
                <div key={g}>
                  <div className="sub">{t(g)}</div>
                  {rs.map((r) => (
                    <ReagentItem key={r.id} r={r} />
                  ))}
                </div>
              )),
            ]}
      </div>
    </aside>
  );
}
