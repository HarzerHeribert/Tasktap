// “A name shown whole”, where a name stands alone or beside others but not under them (a step of a flow in a part's
// List, a board's name over its picture): a name too long for its room is cut after its last whole word that fits,
// then “…”, never inside a word. Names that stand under each other in a column are cut by the browser at the letter,
// so that the column's edge stays even. A first word wider than its room stays whole here, and the browser cuts it.
const ELLIPSIS = '…';
let ruler: CanvasRenderingContext2D | null = null;

/** The font a canvas measures an element's words in. */
export function fontOf(look: CSSStyleDeclaration) {
  return look.fontStyle + ' ' + look.fontWeight + ' ' + look.fontSize + ' ' + look.fontFamily;
}

function measure(font: string) {
  ruler ??= document.createElement('canvas').getContext('2d');
  if (!ruler) return null;
  ruler.font = font;
  return (text: string) => ruler!.measureText(text).width;
}

/** The name in at most `lines` lines of `room`: whole, or broken between words with its last line cut after a whole
 *  word, then “…”. */
export function wholeWords(name: string, room: number, font: string, lines = 1): string {
  const wide = measure(font);
  if (!wide || !(room > 0)) return name;
  const words = name.trim().split(/\s+/);
  const rows: string[][] = [[]];
  for (const word of words) {
    const row = rows.at(-1)!;
    if (!row.length || wide([...row, word].join(' ')) <= room) row.push(word);
    else rows.push([word]);
  }
  if (rows.length <= lines && rows.every((r) => wide(r.join(' ')) <= room)) return name;
  const before = rows.slice(0, lines - 1).map((r) => r.join(' '));
  const last = rows.slice(lines - 1).flat();
  for (let n = last.length - 1; n > 0; n--) {
    const kept = last.slice(0, n).join(' ').replace(/[,;:.]+$/, '') + ELLIPSIS;
    if (wide(kept) <= room) return [...before, kept].join(' ');
  }
  return name;
}

/** The room a name has in its row: the row's width less what stands beside the name and the gaps between them. */
export function roomBeside(name: Element, row: Element, width: number) {
  const look = getComputedStyle(row);
  const laid = [...row.children].filter((c) => getComputedStyle(c).position !== 'absolute');
  const beside = laid.filter((c) => c !== name).reduce((sum, c) => sum + (c as HTMLElement).offsetWidth, 0);
  const gaps = (parseFloat(look.columnGap) || 0) * (laid.length - 1);
  return width - parseFloat(look.paddingLeft) - parseFloat(look.paddingRight) - gaps - beside - 1;
}
