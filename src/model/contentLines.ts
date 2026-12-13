// The short list of what a vessel holds, drawn beside it on the bench when the user asks for it.
import { COMPONENTS, GASES, PHASES } from '../chem/data';
import { liquidML, speciate, type Mixture } from '../chem/mixture';

/** Concentration with a readable unit. */
export function concText(c: number): string {
  if (c >= 0.1) return c.toFixed(2) + ' M';
  if (c >= 1e-3) return (c * 1e3).toFixed(1) + ' mM';
  return (c * 1e6).toFixed(c * 1e6 >= 10 ? 0 : 1) + ' µM';
}

const nameOf = (k: string) => (COMPONENTS[k]?.label ? (PHASES[k + ':p']?.name ?? GASES[k]?.name ?? COMPONENTS[k].label!) : k);

/** Up to `max` lines: the most concentrated dissolved species, then undissolved solids and liquids. */
export function contentLines(mix: Mixture, max = 4): string[] {
  const out: string[] = [];
  const mL = liquidML(mix);
  // leave a line for what has not dissolved
  const solids = Object.entries(mix.phases).filter(([id, p]) => p.n * (PHASES[id]?.M ?? 0) >= 5e-4).length;
  const room = solids ? Math.max(1, max - Math.min(2, solids)) : max;
  const sp = mL > 0.05 ? speciate(mix) : null;
  if (sp)
    for (const [k, c] of Object.entries(sp.c)
      .filter(([k, c]) => c > 2e-6 && k !== 'H+' && k !== 'OH-' && k !== 'H2O')
      .sort((a, b) => b[1] - a[1])
      .slice(0, room))
      out.push(`${nameOf(k)} ${concText(c)}`);
  for (const [id, p] of Object.entries(mix.phases)) {
    if (out.length >= max) break;
    const d = PHASES[id];
    const g = p.n * (d?.M ?? 0);
    if (g < 5e-4) continue;
    out.push(`${id.startsWith('my:') && d ? d.name : (d?.formula ?? id)} ${g < 0.01 ? (g * 1000).toFixed(1) + ' mg' : g.toFixed(2) + ' g'}`);
  }
  if (!out.length && mL > 0.05) out.push(`H2O ${mL.toFixed(1)} mL`);
  return out;
}
