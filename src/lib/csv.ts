/** Rows and fields of a CSV file, whichever separator it uses. Quoted fields can hold line breaks. */
export function readCsv(text: string): string[][] {
  const heading = text.slice(0, text.search(/[\r\n]|$/));
  const count = (mark: string) => heading.split(mark).length;
  const separator = [',', ';', '\t'].reduce((a, b) => (count(b) > count(a) ? b : a));
  const field = new RegExp(`("(?:[^"]|"")*"|[^${separator}\\r\\n]*)(${separator}|\\r?\\n|\\r|$)`, 'y');
  const rows: string[][] = [[]];
  while (field.lastIndex < text.length) {
    const [, value = '', end] = field.exec(text)!;
    rows.at(-1)!.push(value.startsWith('"') ? value.slice(1, -1).replace(/""/g, '"') : value);
    if (end !== separator) rows.push([]);
  }
  return rows.filter((row) => row.some((value) => value !== ''));
}

type Cell = string | number | null;

/**
 * Rows as a CSV file. Text that starts like a formula gets an apostrophe in front, or a spreadsheet would run it:
 * a food's name can come from a list that anyone can add to.
 */
export function writeCsv(rows: Cell[][], separator = ','): string {
  const field = (cell: Cell) => {
    if (cell === null) return '';
    if (typeof cell === 'number') return String(Number(cell.toPrecision(7)));
    const text = /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
    return text.includes(separator) || /["\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return rows.map((row) => `${row.map(field).join(separator)}\r\n`).join('');
}
