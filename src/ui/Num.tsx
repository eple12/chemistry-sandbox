// Numbers that change in place (the clock, readouts) with every digit in a cell of one width,
// so the text keeps its width and nothing beside it moves. The font's own digits differ by a pixel or two.

const CELL: Record<string, number> = { ':': 4, '.': 3 };
const DIGIT = 6;
const cellOf = (ch: string) => (ch >= '0' && ch <= '9' ? DIGIT : CELL[ch]);

export function Num({ text, className }: { text: string; className?: string }) {
  return (
    <span className={className ? `num-cells ${className}` : 'num-cells'}>
      {[...text].map((ch, i) => {
        const w = cellOf(ch);
        return w ? (
          <span key={i} className="cell1" style={{ width: `calc(var(--p) * ${w})` }}>
            {ch}
          </span>
        ) : (
          <span key={i}>{ch}</span>
        );
      })}
    </span>
  );
}

/** Width in UI pixels of the widest text like this one: digits and separators only. */
export const cellsWidth = (text: string) => [...text].reduce((w, ch) => w + (cellOf(ch) ?? DIGIT), 0);
