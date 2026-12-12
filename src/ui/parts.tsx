import { iconUrl, type IconName } from '../art/icons';
import { UI } from '../art/palette';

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
