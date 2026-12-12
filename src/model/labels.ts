// Display names for objects: kind name and a running number per kind, in order of placement.
import { KIND, variantOf } from '../apparatus/registry';
import { getLang, t } from '../i18n';
import type { Experiment } from '../sim/timeline';

const cache = { en: new WeakMap<Experiment, Map<number, string>>(), ko: new WeakMap<Experiment, Map<number, string>>() };

export function labels(exp: Experiment): Map<number, string> {
  const byLang = cache[getLang()];
  const hit = byLang.get(exp);
  if (hit) return hit;
  const out = new Map<number, string>();
  const count: Record<string, number> = {};
  for (const s of exp.scenes)
    for (const op of s.ops) {
      if (op.type !== 'place' || out.has(op.obj)) continue;
      const k = KIND[op.kind];
      if (!k) continue;
      count[k.id] = (count[k.id] ?? 0) + 1;
      out.set(op.obj, `${t(k.name)} ${count[k.id]}`);
    }
  // names the user gave win; the numbering above stays as it was
  for (const [id, n] of Object.entries(exp.names ?? {})) out.set(Number(id), n);
  byLang.set(exp, out);
  return out;
}

export const labelOf = (exp: Experiment, id: number) => labels(exp).get(id) ?? t('Object {n}', { n: id });

export const sizeOf = (kind: string, variant: string) => {
  const k = KIND[kind];
  return k && k.variants.length > 1 ? t(variantOf(kind, variant).label) : '';
};
