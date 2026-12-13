// A small absorbance scan of the sample in a spectrophotometer, drawn in pixels.
import { useEffect, useMemo, useRef } from 'react';
import { css } from '../art/color';
import { ACCENT, PAPER } from '../art/palette';
import type { Mixture } from '../chem/mixture';
import { spectrum } from '../sim/instruments';
import { waveColour } from '../board/drawDevices';
import { t } from '../i18n';

const W = 100;
const H = 40;
const FROM = 380;
const TO = 900;

export function Spectrum({ mix, path, blank, nm }: { mix: Mixture; path: number; blank: number; nm: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pts = useMemo(() => spectrum(mix, path, FROM, TO, (TO - FROM) / (W - 1)).map((p) => ({ nm: p.nm, A: p.A - blank })), [mix, path, blank]);
  const top = Math.max(0.2, Math.ceil(Math.max(...pts.map((p) => p.A)) * 5) / 5);
  const peak = pts.reduce((a, b) => (b.A > a.A ? b : a));

  useEffect(() => {
    const c = ref.current?.getContext('2d');
    if (!c) return;
    c.clearRect(0, 0, W, H);
    // the visible band along the foot
    for (let x = 0; x < W; x++) {
      c.fillStyle = css(waveColour(FROM + ((TO - FROM) * x) / (W - 1)));
      c.fillRect(x, H - 2, 1, 2);
    }
    c.fillStyle = css(PAPER[5]);
    for (let x = 0; x < W; x += 4) c.fillRect(x, Math.round((H - 3) / 2), 1, 1);
    const yOf = (A: number) => Math.round((H - 3) - (Math.max(0, Math.min(top, A)) / top) * (H - 4));
    // where it is set to read
    const mx = Math.round(((nm - FROM) / (TO - FROM)) * (W - 1));
    if (mx >= 0 && mx < W) {
      c.fillStyle = css(PAPER[4]);
      for (let y = 0; y < H - 2; y += 2) c.fillRect(mx, y, 1, 1);
    }
    c.fillStyle = css(ACCENT[1]);
    let prev = yOf(pts[0].A);
    for (let x = 0; x < W; x++) {
      const y = yOf(pts[x]?.A ?? 0);
      const a = Math.min(prev, y);
      const b = Math.max(prev, y);
      c.fillRect(x, a, 1, Math.max(1, b - a));
      prev = y;
    }
  }, [pts, top, nm]);

  return (
    <div className="spectrum">
      <canvas ref={ref} width={W} height={H} />
      <div className="axis">
        <span>{FROM}</span>
        <span>{TO} nm</span>
      </div>
      {peak.A > 0.02 && (
        <div className="row">
          <span className="label">{t('Peak')}</span>
          <span className="val">{Math.round(peak.nm)}</span>
          <span className="unit">nm</span>
        </div>
      )}
    </div>
  );
}
