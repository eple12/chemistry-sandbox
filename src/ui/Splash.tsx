import { useEffect, useState } from 'react';
import { logoUrl } from '../art/logo';

export const APP_NAME = 'Chemistry Sandbox';

/** The mark and name while fonts and art get ready; a click skips it. */
export function Splash({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    let live = true;
    const min = new Promise((r) => setTimeout(r, 1100));
    Promise.all([document.fonts?.ready, min]).then(() => live && setLeaving(true));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(onDone, 260);
    return () => clearTimeout(t);
  }, [leaving, onDone]);
  return (
    <div className={'splash' + (leaving ? ' out' : '')} onPointerDown={() => setLeaving(true)}>
      <img className="logo big" src={logoUrl()} alt="" draggable={false} />
      <div className="appname">{APP_NAME}</div>
      <div className="load">
        <div />
      </div>
    </div>
  );
}
