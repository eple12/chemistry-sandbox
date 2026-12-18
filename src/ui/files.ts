// Experiments to and from JSON files.
import { t } from '../i18n';
import { checkExperiment } from '../sim/validate';
import type { Experiment } from '../sim/timeline';

export function exportExperiment(exp: Experiment) {
  const blob = new Blob([JSON.stringify(exp, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (exp.title.trim() || 'experiment').replace(/[^\w\- ]+/g, '') + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** A script (see "Scripts (JSON)" in the README): scenes of timed steps, not recorded ops. */
const isScript = (v: unknown): boolean => {
  const scenes = (v as { scenes?: unknown } | null)?.scenes;
  return Array.isArray(scenes) && scenes.length > 0 && scenes.every((s) => !!s && typeof s === 'object' && !('ops' in s));
};

/** The experiment in JSON text, an experiment file or a script; otherwise the message to show. */
export async function readExperimentText(text: string): Promise<Experiment | string> {
  const no = t('Not an experiment file');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return no;
  }
  try {
    const exp = checkExperiment(json);
    if (exp) return exp;
    if (!isScript(json)) return no;
    // the lab loads only when a script is opened
    const { runScript } = await import('../api/script');
    return runScript(json as Parameters<typeof runScript>[0]).lab.toJSON();
  } catch (e) {
    return e instanceof Error && e.message ? e.message.slice(0, 160) : no;
  }
}

/** The experiment in a picked file. */
export async function readExperimentFile(f: File): Promise<Experiment | string> {
  return readExperimentText(await f.text());
}
