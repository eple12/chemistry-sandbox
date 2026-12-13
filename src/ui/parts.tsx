import { iconUrl, type IconName } from '../art/icons';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { UI } from '../art/palette';
import { t } from '../i18n';
import { coarse } from './layout';

export function Icon({ name, off }: { name: IconName; off?: boolean }) {
  return <img className="icon" src={iconUrl(name, off ? UI.textOff : UI.text)} alt="" draggable={false} />;
}

export function IconButton(props: { icon: IconName; tip: string; onClick: () => void; disabled?: boolean; className?: string }) {
  return (
    <button
      className={props.className ? `ibtn ${props.className}` : 'ibtn'}
      data-tip={props.tip}
      aria-label={props.tip}
      disabled={props.disabled}
      onClick={(e) => {
        // a button inside a clickable row acts on its own
        e.stopPropagation();
        props.onClick();
      }}
    >
      <Icon name={props.icon} off={props.disabled} />
    </button>
  );
}

/** A remove button that asks once: the first press turns it into a labelled red button, the second removes.
 *  `always` asks with a mouse too; otherwise only a finger, which slips more easily, is asked. */
export function ConfirmButton(props: { icon: IconName; tip: string; label: string; onConfirm: () => void; always?: boolean }) {
  const [armed, setArmed] = useState(false);
  const box = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!armed) return;
    // a press anywhere else, or a moment's wait, puts the question away
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setArmed(false);
    };
    const timer = setTimeout(() => setArmed(false), 4000);
    document.addEventListener('pointerdown', away, true);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      clearTimeout(timer);
    };
  }, [armed]);
  if (armed)
    return (
      <button
        ref={box}
        className="tbtn danger confirm"
        autoFocus
        onClick={(e) => {
          e.stopPropagation();
          setArmed(false);
          props.onConfirm();
        }}
      >
        {props.label}
      </button>
    );
  return <IconButton icon={props.icon} tip={props.tip} onClick={() => (props.always || coarse() ? setArmed(true) : props.onConfirm())} />;
}

/** A search field with a small magnifier in front. */
export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="find">
      <Icon name="search" />
      <input className="num name-in" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} />
    </label>
  );
}

/** Scene time as m:ss.s */
export const clock = (t: number) => {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
};

// Full screen, with the webkit names an iPad still uses. An iPhone offers none: no button there.
type Webkit = { webkitFullscreenElement?: Element | null; webkitFullscreenEnabled?: boolean; webkitExitFullscreen?: () => void };
const doc = () => document as Document & Webkit;
const fsElement = () => document.fullscreenElement ?? doc().webkitFullscreenElement ?? null;
const fsEnabled = () => !!(document.fullscreenEnabled || doc().webkitFullscreenEnabled);
const onFs = (f: () => void) => {
  document.addEventListener('fullscreenchange', f);
  document.addEventListener('webkitfullscreenchange', f);
  return () => {
    document.removeEventListener('fullscreenchange', f);
    document.removeEventListener('webkitfullscreenchange', f);
  };
};

function toggleFullscreen() {
  if (fsElement()) {
    if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
    else doc().webkitExitFullscreen?.();
    return;
  }
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
  else el.webkitRequestFullscreen?.();
}

/** The corner button, on the main menu and in the editor alike. */
export function FullscreenButton() {
  const on = useSyncExternalStore(onFs, () => !!fsElement());
  if (!fsEnabled()) return null;
  return <IconButton className="mini" icon={on ? 'fullscreenOff' : 'fullscreen'} tip={on ? t('Leave full screen') : t('Full screen')} onClick={toggleFullscreen} />;
}
