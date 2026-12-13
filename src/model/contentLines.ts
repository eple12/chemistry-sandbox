// What a vessel holds, as rows like its properties panel, drawn beside it on the bench when the user asks for it.
import { COMPONENTS, GASES, MOLAR_GAS_ML, PHASES } from '../chem/data';
import { liquidML, speciate, type Mixture } from '../chem/mixture';

/** Concentration with a readable unit. */
export function concText(c: number): string {
  if (c >= 0.1) return c.toFixed(2) + ' M';
  if (c >= 1e-3) return (c * 1e3).toFixed(1) + ' mM';
  return (c * 1e6).toFixed(c * 1e6 >= 10 ? 0 : 1) + ' µM';
}

const nameOf = (k: string) => (COMPONENTS[k]?.label ? (PHASES[k + ':p']?.name ?? GASES[k]?.name ?? COMPONENTS[k].label!) : k);

/** Water, then every dissolved species by concentration, then what has not dissolved, then the gas
 *  that formed in it or went through it: [name, amount] rows. */
export function contentLines(mix: Mixture): [string, string][] {
  const out: [string, string][] = [];
  const mL = liquidML(mix);
  const sp = mL > 0.05 ? speciate(mix) : null;
  if (mL > 0.05) out.push(['H2O', mL.toFixed(1) + ' mL']);
  if (sp)
    for (const [k, c] of Object.entries(sp.c)
      .filter(([k, c]) => c > 2e-6 && k !== 'H+' && k !== 'OH-' && k !== 'H2O')
      .sort((a, b) => b[1] - a[1]))
      out.push([nameOf(k), concText(c)]);
  for (const [id, p] of Object.entries(mix.phases)) {
    const d = PHASES[id];
    const g = p.n * (d?.M ?? 0);
    if (g < 5e-5) continue;
    out.push([id.startsWith('my:') && d ? d.name : (d?.formula ?? id), g < 0.01 ? (g * 1000).toFixed(1) + ' mg' : g.toFixed(2) + ' g']);
  }
  for (const [g, n] of Object.entries(mix.gasTotal)) {
    if (n <= 1e-6) continue;
    out.push([(GASES[g]?.name ?? g) + '(g)', (n * MOLAR_GAS_ML).toFixed(1) + ' mL']);
  }
  return out;
}
