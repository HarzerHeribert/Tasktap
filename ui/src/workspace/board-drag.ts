// “Hands on the board”. Text coming from an agent keeps its speaker. In the
// other direction only stable plan keys travel, never rendered card contents.
const referenceType = 'application/x-tasktap-board-reference';
const speakerType = 'application/x-tasktap-speaker';
export const speaker = (data: DataTransfer) => data.getData(speakerType) || null;

export function dragWords(event: DragEvent, words: string, agent?: string | null) {
  const data = event.dataTransfer;
  if (!data || !words.trim()) return;
  data.effectAllowed = 'copy';
  data.setData('text/plain', words);
  if (agent) data.setData(speakerType, agent);
  // A session sheet covers the board. Leave the drag source mounted while
  // the pointer reaches the board underneath, and restore the sheet on Escape.
  const source = event.currentTarget;
  const sheet = source instanceof Element && source.closest('.popup-layer');
  if (sheet && document.querySelector('.project-board')) {
    const frame = requestAnimationFrame(() => sheet.setAttribute('data-dragging-answer', ''));
    const finish = () => {
      cancelAnimationFrame(frame);
      sheet.removeAttribute('data-dragging-answer');
      document.removeEventListener('dragend', finish, true);
      document.removeEventListener('drop', finish, true);
    };
    document.addEventListener('dragend', finish, true);
    document.addEventListener('drop', finish, true);
  }
}

export function references(project: string, keys: string[]) {
  return { project, keys: keys.filter((k) => /^(?:pin|part)(?:\/[\p{L}\p{N}-]+)+$/u.test(k)) };
}
type References = ReturnType<typeof references>;
export function startReference(data: DataTransfer, ref: References) {
  data.effectAllowed = 'copyMove';
  data.setData(referenceType, JSON.stringify(ref));
  data.setData('text/plain', ref.keys.map((k) => 'tasktap project read --at ' + k).join(' && '));
}
export function referenceOver(event: DragEvent) {
  if (event.dataTransfer?.types.includes(referenceType)) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }
}
export function dropReference(event: DragEvent, accept: (text: string, project: string) => void) {
  const data = event.dataTransfer?.getData(referenceType);
  if (!data) return;
  event.preventDefault();
  event.stopPropagation();
  let ref: References;
  try {
    ref = JSON.parse(data);
  } catch {
    return;
  }
  if (typeof ref?.project !== 'string' || !Array.isArray(ref.keys)) return;
  const keys = references(
    ref.project,
    ref.keys.filter((k) => typeof k === 'string'),
  ).keys;
  if (keys.length) accept(keys.map((k) => 'tasktap project read --at ' + k).join(' && '), ref.project);
}
