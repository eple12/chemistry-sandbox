// Chemical formulas with sub- and superscripts in the small pixel font.
import type { ReactNode } from 'react';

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

export function Formula({ text }: { text: string }) {
  // a trailing concentration ("HCl 0.1 M") stays plain
  const m = /^(\S+)( .*)?$/.exec(text);
  const head = m?.[1] ?? text;
  const rest = m?.[2] ?? '';
  const ionic = /[+-]$/.test(text) || / \d*[+-]$/.test(text);
  const [b, charge] = ionic ? splitCharge(text) : [head, ''];
  return (
    <span className="formula">
      {body(b, 'b')}
      {charge && <sup className="fsup">{charge}</sup>}
      {!ionic && rest}
    </span>
  );
}
