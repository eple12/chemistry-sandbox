// Choosing an ID: shown once after signing in while the account has none, or when asked for.
// The ID sits beside the name in the gallery and the member list, so two people with one name
// can be told apart. It is chosen once.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { t as tr } from '../i18n';
import { store } from '../model/store';
import { claimHandle, handleFree, HANDLE, useCloud } from '../cloud/cloud';
import { IconButton } from './parts';

let open = false;
const listeners = new Set<() => void>();
const setOpen = (v: boolean) => {
  open = v;
  listeners.forEach((l) => l());
};
const useOpen = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => open,
  );
export const openHandlePicker = () => setOpen(true);

/** Put off for this visit: asked again on the next one. */
const LATER = 'chem-sandbox:handle-later';

/** '@id' for showing beside a name. */
export const at = (h: string | null | undefined) => (h ? '@' + h : '');

type Check = 'empty' | 'bad' | 'checking' | 'free' | 'taken' | 'unknown';

export function HandlePicker() {
  const c = useCloud();
  const shown = useOpen();
  const [draft, setDraft] = useState('');
  const [check, setCheck] = useState<Check>('empty');
  const [working, setWorking] = useState(false);
  // once after signing in, for an account without an ID
  useEffect(() => {
    if (c.user && c.handleKnown && !c.handle && !sessionStorage.getItem(LATER)) setOpen(true);
    if (c.handle || !c.user) setOpen(false);
  }, [c.user, c.handleKnown, c.handle]);
  // whether the ID is free, a moment after typing stops
  useEffect(() => {
    if (!draft) return setCheck('empty');
    if (!HANDLE.test(draft)) return setCheck('bad');
    setCheck('checking');
    let live = true;
    const t = setTimeout(() => {
      handleFree(draft).then(
        (free) => live && setCheck(free ? 'free' : 'taken'),
        () => live && setCheck('unknown'),
      );
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [draft]);
  if (!shown || !c.user || c.handle) return null;
  const later = () => {
    sessionStorage.setItem(LATER, '1');
    setOpen(false);
  };
  const take = async () => {
    setWorking(true);
    const r = await claimHandle(draft);
    setWorking(false);
    if (r === 'ok') store.say(tr('Your ID is {id}', { id: at(draft) }), true);
    else if (r === 'taken') setCheck('taken');
    else store.say(tr('Could not set the ID'));
  };
  const note: Record<Check, string> = {
    empty: tr('Lower-case letters, digits and _, 3 to 20'),
    bad: tr('Lower-case letters, digits and _, 3 to 20'),
    checking: tr('Checking'),
    free: tr('Free to use'),
    taken: tr('Someone has this ID'),
    unknown: tr('Could not check. Try again'),
  };
  return (
    <div className="shade" onPointerDown={(e) => e.target === e.currentTarget && later()}>
      <div className="dialog small">
        <div className="dhead">
          <span>{tr('Choose your ID')}</span>
          <div className="spacer" />
          <IconButton icon="close" tip={tr('Later')} onClick={later} />
        </div>
        <div className="hbody">
          <p className="dim">{tr('It shows beside your name in the gallery and the member list. It cannot be changed later')}</p>
          <label className="hfield">
            <span className="hat">@</span>
            <input
              className="num name-in"
              autoFocus
              maxLength={20}
              value={draft}
              spellCheck={false}
              autoCapitalize="none"
              autoComplete="off"
              onChange={(e) => setDraft(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter' && check === 'free' && !working) void take();
                if (e.key === 'Escape') later();
              }}
            />
          </label>
          <span className={'hnote ' + (check === 'free' ? 'ok' : check === 'taken' || check === 'unknown' ? 'warn' : 'dim')}>{note[check]}</span>
          <div className="row2">
            <button className="tbtn" onClick={later}>
              {tr('Later')}
            </button>
            <button className="tbtn primary" disabled={check !== 'free' || working} onClick={take}>
              {tr('Use this ID')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
