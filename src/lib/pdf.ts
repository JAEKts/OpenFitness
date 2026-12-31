import { lockPdf } from './pdf-lock.ts';
import type { Lock } from './zip.ts';

/**
 * Writes a PDF, with just enough of the format for a few pages of text, lines and shapes. The text is in
 * Helvetica, one of the fonts every PDF reader brings along, so none has to go in the file.
 *
 * Everything is measured in points, 72 to an inch, from the top left corner of the page.
 */
export type Colour = `#${string}`;
export type Letters = { size?: number; bold?: boolean; colour?: Colour };
export type Pen = { colour?: Colour; width?: number; dashed?: boolean };
export type Pdf = { title: string; width: number; height: number; pages: string[] };

const black = '#1C1F22';

/** How wide the letters from space to ÿ are, in thousandths of the size. From Adobe's metrics for its core fonts. */
const widths = [
  '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584 0 556 0 222 556 333 1000 556 556 333 1000 667 333 1000 0 611 0 0 222 222 333 333 350 556 1000 333 1000 500 333 944 0 500 667 278 333 556 556 556 556 260 556 333 737 370 556 584 333 737 333 400 584 333 333 333 556 537 278 333 333 365 556 834 834 834 611 667 667 667 667 667 667 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 500 556 556 556 556 278 278 278 278 556 556 556 556 556 556 556 584 611 556 556 556 556 500 556 500',
  '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584 0 556 0 278 556 500 1000 556 556 333 1000 667 333 1000 0 611 0 0 278 278 500 500 350 556 1000 333 1000 556 333 944 0 500 667 278 333 556 556 556 556 280 556 333 737 370 556 584 333 737 333 400 584 333 333 333 611 556 278 333 333 365 556 834 834 834 611 722 722 722 722 722 722 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 556 556 556 556 556 278 278 278 278 611 611 611 611 611 611 611 584 611 611 611 611 611 556 611 556',
].map((row) => row.split(' ').map(Number));

/** What Windows' alphabet, the one these fonts go by, has from 128 to 159. */
const windows = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';

/** Text in that alphabet, one byte a letter. Accents it doesn't have are left off, and other scripts become "?". */
function toWindows(text: string): string {
  let letters = '';
  for (const letter of text.normalize('NFC').replace(/\s/g, ' ').replace(/−/g, '–')) {
    const place = windows.indexOf(letter);
    if (place >= 0) letters += String.fromCharCode(128 + place);
    else if (letter <= '~' || (letter >= '¡' && letter <= 'ÿ')) letters += letter;
    else
      letters += letter
        .normalize('NFD')
        .charAt(0)
        .replace(/[^ -~]/, '?');
  }
  return letters;
}

export function textWidth(text: string, { size = 10, bold = false }: Letters = {}): number {
  let sum = 0;
  for (const letter of toWindows(text)) sum += widths[bold ? 1 : 0]![letter.charCodeAt(0) - 32]!;
  return (sum * size) / 1000;
}

/** The start of a text that's too long for its place, with dots after it. */
export function fitText(text: string, width: number, letters: Letters = {}): string {
  if (textWidth(text, letters) <= width) return text;
  let end = text.length;
  while (end > 0 && textWidth(`${text.slice(0, end).trimEnd()}…`, letters) > width) end--;
  return `${text.slice(0, end).trimEnd()}…`;
}

/** A paragraph as lines that fit. */
export function wrapText(text: string, width: number, letters: Letters = {}): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`;
    if (lines.length > 0 && textWidth(longer, letters) <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

const round = (n: number) => String(Math.round(n * 100) / 100);
const paint = (colour: Colour) => [1, 3, 5].map((at) => round(parseInt(colour.slice(at, at + 2), 16) / 255)).join(' ');
/** Brackets and backslashes mean something else in a PDF, and line breaks may be changed on the way. */
const quoted = (letters: string) =>
  `(${letters
    .replace(/[\\()]/g, '\\$&')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')})`;

/** One line of text. `x` is where it starts, or where it ends when it's lined up on the right. */
export function drawText(
  text: string,
  x: number,
  y: number,
  { size = 10, bold = false, colour = black, align = 'left' }: Letters & { align?: 'left' | 'right' | 'center' } = {},
): string {
  const shift = { left: 0, right: 1, center: 0.5 }[align] * textWidth(text, { size, bold });
  const place = `1 0 0 -1 ${round(x - shift)} ${round(y)} Tm`;
  return `BT ${paint(colour)} rg /F${bold ? 2 : 1} ${size} Tf ${place} ${quoted(toWindows(text))} Tj ET`;
}

/** A line from point to point. */
export function drawLine(points: { x: number; y: number }[], { colour = black, width = 1, dashed = false }: Pen = {}) {
  const path = points.map(({ x, y }, i) => `${round(x)} ${round(y)} ${i === 0 ? 'm' : 'l'}`).join(' ');
  return `${paint(colour)} RG ${width} w 1 J 1 j [${dashed ? `${width * 3} ${width * 3.5}` : ''}] 0 d ${path} S`;
}

export function drawBox(x: number, y: number, width: number, height: number, colour: Colour = black): string {
  return `${paint(colour)} rg ${[x, y, width, height].map(round).join(' ')} re f`;
}

/** Dots are the shortest line there is, with round ends. */
export const drawDots = (points: { x: number; y: number }[], radius: number, colour: Colour = black) =>
  points
    .map(({ x, y }) =>
      drawLine(
        [
          { x, y },
          { x: x + 0.01, y },
        ],
        { colour, width: radius * 2 },
      ),
    )
    .join('\n');

const toBytes = (letters: string) => Uint8Array.from(letters, (letter) => letter.charCodeAt(0));
const toLetters = (bytes: Uint8Array) => Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');

/** Text outside the pages, such as the title, can be in any script. */
const wide = (text: string) =>
  `\u00fe\u00ff${Array.from({ length: text.length }, (_, i) => text.charCodeAt(i))
    .map((unit) => String.fromCharCode(unit >> 8, unit & 0xff))
    .join('')}`;

export function makePdf({ title, width, height, pages }: Pdf, made: Date, lock?: Lock): Uint8Array {
  const locked = lock && lockPdf(lock);
  const seal = (letters: string) => (locked ? toLetters(locked.seal(toBytes(letters))) : letters);
  const text = (letters: string) => quoted(seal(letters));
  const at = `D:${made.toISOString().replace(/\D/g, '').slice(0, 14)}Z`;
  const first = 6; // each page is two objects from here on: the page and what's on it
  const objects = [
    `<< /Type /Catalog /Pages 2 0 R /Lang ${text('en')} /ViewerPreferences << /DisplayDocTitle true >> ` +
      '/Extensions << /ADBE << /BaseVersion /1.7 /ExtensionLevel 8 >> >> >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${first + 2 * i} 0 R`).join(' ')}] >>`,
    ...['Helvetica', 'Helvetica-Bold'].map(
      (font) => `<< /Type /Font /Subtype /Type1 /BaseFont /${font} /Encoding /WinAnsiEncoding >>`,
    ),
    `<< /Title ${text(wide(title))} /Producer ${text('OpenFitness')} /CreationDate ${text(at)} >>`,
    ...pages.flatMap((page, i) => {
      const content = seal(`1 0 0 -1 0 ${height} cm\n${page}`); // turns the page, so y goes down
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Contents ${first + 2 * i + 1} 0 R ` +
          '/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>',
        `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
      ];
    }),
    ...(locked ? [locked.entry] : []),
  ];

  let file = '%PDF-1.7\n%\u00e2\u00e3\u00cf\u00d3\n'; // the second line says that it isn't plain text
  const places = objects.map((object, i) => {
    const place = file.length;
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(place).padStart(10, '0')} 00000 n \n`;
  });
  const size = objects.length + 1;
  const id = lock ? `<${Array.from(lock.random(16), (byte) => byte.toString(16).padStart(2, '0')).join('')}>` : '';
  file +=
    `xref\n0 ${size}\n0000000000 65535 f \n${places.join('')}` +
    `trailer\n<< /Size ${size} /Root 1 0 R /Info 5 0 R ${lock ? `/Encrypt ${size - 1} 0 R /ID [${id} ${id}] ` : ''}>>\n` +
    `startxref\n${file.length}\n%%EOF\n`;
  return toBytes(file);
}
