// Experiments to and from JSON files.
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

/** The experiment in a picked file, or null when it is not one. */
export async function readExperimentFile(f: File): Promise<Experiment | null> {
  try {
    return checkExperiment(JSON.parse(await f.text()));
  } catch {
    return null;
  }
}
