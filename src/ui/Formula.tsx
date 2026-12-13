// Chemical formulas with sub- and superscripts in the small pixel font.
import { Fragment, type ReactNode } from 'react';

/** Split "SO4 2-", "Cu2+", "Ag(NH3)2+" into body and charge. */
function splitCharge(s: string): [string, string] {
  const single = /^([A-Z][a-z]?)(\d[+-])$/.exec(s);
  if (single) return [single[1], single[2]];
  const spaced = /^(.*\S) (\d*[+-])$/.exec(s);
  if (spaced) return [spaced[1], spaced[2]];
  const tail = /^(.*[A-Za-z0-9)\]])([+-])$/.exec(s);
  if (tail) return [tail[1], tail[2]];
  return [s, ''];
}

/** Digits right after an element symbol or a bracket are subscripts; a leading count is not. */
function body(s: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  let buf = '';
  let i = 0;
  const flush = () => {
    if (buf) out.push(buf);
    buf = '';
  };
  while (i < s.length) {
    const ch = s[i];
    if (/\d/.test(ch) && i > 0 && /[A-Za-z)\]]/.test(s[i - 1])) {
      let j = i;
      while (j < s.length && /\d/.test(s[j])) j++;
      flush();
      out.push(
        <sub key={key + i} className="fsub">
          {s.slice(i, j)}
        </sub>,
      );
      i = j;
      continue;
    }
    // hydrate separator: shown as a gap
    buf += ch === '.' || ch === '\u00b7' ? ' ' : ch;
    i++;
  }
  flush();
  return out;
}

/** A word that is a formula: it starts with an element symbol or a bracket. "0.1", "M" or "진한" are not. */
const isFormula = (w: string) => /^[A-Z(\[]/.test(w) && /\d/.test(w) && !/^[A-Z]$/.test(w);

export function Formula({ text }: { text: string }) {
  const ionic = /[+-]$/.test(text) || / \d*[+-]$/.test(text);
  if (ionic) {
    const [b, charge] = splitCharge(text);
    return (
      <span className="formula">
        {body(b, 'b')}
        {charge && <sup className="fsup">{charge}</sup>}
      </span>
    );
  }
  // word by word: the formula gets its subscripts wherever it stands ("진한 H2SO4", "CuSO4 5H2O"),
  // a concentration ("HCl 0.1 M") stays plain
  const words = text.split(' ');
  return (
    <span className="formula">
      {words.map((w, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          {i === 0 || isFormula(w) ? body(w, 'w' + i) : w}
        </Fragment>
      ))}
    </span>
  );
}
