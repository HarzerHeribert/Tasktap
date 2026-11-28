// “Record” and “Realignment”, decision 2: a write line keeps the previous block of each entry it changed. The
// sentence of a block is what follows its heading and its metadata lines (Key:, By:, Part: and the like).
export function blockSentence(block: string) {
  const lines = block.replace(/\r\n/g, '\n').split('\n');
  let i = 0;
  if (lines[0]?.startsWith('#')) i++;
  while (i < lines.length && /^[A-Z][A-Za-z -]*: /.test(lines[i]!)) i++;
  return lines.slice(i).join('\n').trim();
}
