import { iconUrl, type IconName } from '../art/icons';
import { useSyncExternalStore } from 'react';
import { UI } from '../art/palette';
import { t } from '../i18n';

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
