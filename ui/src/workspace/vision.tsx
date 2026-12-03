// “Vision and Build”. The card and the Vision stage read the same four plan entries. “Realignment”: a line an agent
// wrote holds at once with the agent's mark and a new sign; the person edits any line in place, takes an agent's new
// line back, or goes back on a line of their own. Nothing here is taken or agreed.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { PlanElement, PlanPage, SeenWrite } from '../../../core/proto/protocol.ts';
import { DeliveryRings } from './delivery.tsx';
import { serves } from '../page.ts';
import { Refused } from '../signs/index.tsx';
import { changePlan, planFor, write, writePlan } from './plan-reader.ts';
import { AuthorMark, TakeBackKey, WhatChanged } from './authored.tsx';
import { Foretold, foretell, setEarlier } from './outcome.tsx';
import { WriterMark } from './writer-mark.tsx';
import './purpose.css';

const fields = [
  ['purpose', 'Purpose'],
  ['vision/for-whom', 'For whom'],
  ['vision/done-when', 'Done when'],
  ['vision/left-out', 'Left out'],
] as const;

type LineEdit = { compared?: boolean; element: PlanElement; text: string; rev: number };

// “Powers over the plan”. Remember one edit per line across board and Vision
// tabs. Only the element that was saved can invalidate its own undo.
type SavedLine = { before?: PlanElement; after?: PlanElement; rev: number };
const undoLines = new Map<string, SavedLine>();
export function rememberVisionLine(page: PlanPage, key: string, after: PlanElement | undefined, rev: number) {
  if (!fields.some(([at]) => at === key)) return false;
  undoLines.set(page.project_id + '/' + key, { before: page.items.find(i => i.element.key === key)?.element, after, rev });
  return true;
}
function matchesLine(item: PlanElement | undefined, saved: SavedLine) {
  if (!saved.after) return !item;
  return item?.text === saved.after.text && item.name === saved.after.name && JSON.stringify(item.pictures) === JSON.stringify(saved.after.pictures);
}
const plain = ({ author: _author, ...element }: PlanElement): PlanElement => element;
/** The way back on a line of the person's own: it names the line and what the press does to it. While it stands, the
 *  earlier words wait unseen under the line; while the pointer or the keyboard is on it they stand in its place, or
 *  the line shows as about to go when the person had added it. */
function GoBackKey({ project, at, label, before, busy, restore }: { project: string; at: string; label: string; before?: string; busy: boolean; restore: () => void }) {
  useEffect(() => {
    setEarlier(project, at, before);
    return () => setEarlier(project, at, undefined);
  }, [project, at, before]);
  return <button type="button" class="btn" disabled={busy} data-outcome-key={before === undefined ? 'leaves' : 'returns'}
    title={before === undefined ? 'Removes your ' + label + ' line' : 'Brings back “' + before + '”'}
    {...foretell(() => [[at, before === undefined ? 'leaves' : 'returns']], (key) => (before === undefined ? [key.closest('.vision-line')!] : []))}
    onClick={e => { e.stopPropagation(); restore(); }}>{before === undefined ? 'Remove your ' + label + ' line' : 'Undo your change to ' + label}</button>;
}
export function VisionLines({ page, interactive = true, card = false, onEditing, fresh }: {
  page: PlanPage; interactive?: boolean; card?: boolean; onEditing?: (active: boolean) => void;
  /** Lines that were new when the person opened Vision: their sign and their Take back stay for the visit. */
  fresh?: Map<string, SeenWrite>;
}) {
  const [edit, setEdit] = useState<LineEdit>();
  const [busy, setBusy] = useState(false);
  const [error, say] = useState('');
  const lines = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => { if (edit) field.current?.focus(); }, [edit?.element.key]);
  useEffect(() => { onEditing?.(!!edit); return () => onEditing?.(false); }, [!!edit, onEditing]);
  const close = () => {
    const row = field.current?.closest('.vision-line');
    const restore = lines.current?.contains(document.activeElement);
    setEdit(undefined); say('');
    if (restore) requestAnimationFrame(() => row?.querySelector<HTMLButtonElement>('button.vision-value')?.focus({ preventScroll: true }));
  };
  const save = async () => {
    if (!edit || busy || edit.rev !== page.rev) return;
    setBusy(true);
    say('');
    const { element, rev } = edit;
    const text = edit.text.trim();
    try {
      const after = { ...plain(element), text };
      const result = await writePlan(page.project_id, write(after), rev);
      rememberVisionLine(page, element.key, after, result.rev);
      close();
    } catch (e) {
      say(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  };
  useEffect(() => {
    for (const [key] of fields) {
      const id = page.project_id + '/' + key, undo = undoLines.get(id);
      if (!undo || page.rev === undo.rev) continue;
      const current = page.items.find(i => i.element.key === key)?.element;
      if (!matchesLine(current, undo)) undoLines.delete(id);
    }
  }, [page]);
  const reader = planFor(page.project_id);
  /** One line: its words (or its editor), and the way back on a change of the person's own. On the board's card the
   *  purpose is the statement, large, and the three other lines are columns, a quiet label over the whole text. */
  const line = (key: string, label: string) => {
    const element = page.items.find(i => i.element.key === key)?.element;
    const historyKey = page.project_id + '/' + key;
    const undo = undoLines.get(historyKey);
    const matches = undo && matchesLine(element, undo);
    const restore = async () => {
      if (!undo || busy || !matches) return;
      setBusy(true); say('');
      try {
        const args = { project_id: page.project_id, if_rev: page.rev };
        if (serves('plan.restore')) await changePlan('plan.restore', { ...args, at: key, change_rev: undo.rev });
        else await writePlan(page.project_id, undo.before ? write(plain(undo.before)) : { kind: 'remove', at: key }, page.rev);
        undoLines.delete(historyKey);
      } catch (e) { say(e instanceof Error ? e.message : String(e)); }
      finally { setBusy(false); }
    };
    const text = element?.text ?? '';
    const editing = edit?.element.key === key;
    const newWrite = reader.newWrites(key).at(-1) ?? fresh?.get(key);
    const words = <Foretold project={page.project_id} at={key}><span>{text || '—'}</span></Foretold>;
    // On the card the writer's mark stands in the label; the statement, which has none, carries it only while new.
    const lead = card ? (key === 'purpose' && newWrite && element ? <WriterMark author={element.author} fresh/> : null)
      : <span class="mark-column"><AuthorMark author={element?.author} fresh={!!newWrite}/></span>;
    const end = card ? null : <span class="entry-end"><DeliveryRings page={page} at={key}/></span>;
    const value = editing ? <div class="vision-edit" onPointerDown={e => e.stopPropagation()} onKeyDown={e => {
      e.stopPropagation();
      if (e.isComposing) return;
      if (e.key === 'Escape') { e.preventDefault(); if (!busy) close(); }
      if (e.key === 'Enter' && e.target === field.current && !e.shiftKey) {
        e.preventDefault(); if (edit.text.trim() && edit.rev === page.rev) void save();
      }
    }}>
      <textarea rows={1} ref={field} aria-label={label} value={edit.text} disabled={busy}
        onInput={e => setEdit({ ...edit, text: e.currentTarget.value })}/>
      {edit.rev !== page.rev ? <Refused>{label} changed while you were editing. <button type="button" class="btn" onClick={() => {
        setEdit({ ...edit, compared: true, rev: page.rev, element: element ?? edit.element });
        field.current?.focus();
      }}>Compare edits</button></Refused> : edit.compared && <div class="edit-comparison"><h3>Current {label.toLowerCase()}</h3><p>{text || '—'}</p></div>}
      {error && <Refused>{error}</Refused>}
      <div class="plan-actions">
        <button class="btn" type="button" disabled={busy || !edit.text.trim() || edit.rev !== page.rev} onClick={() => void save()}>Save</button>
        <button class="btn" type="button" disabled={busy} onClick={close}>Cancel</button>
      </div>
    </div> : interactive ? <button type="button" class="vision-value"
      aria-label={'Edit ' + label} title={card ? undefined : text || label}
      onPointerDown={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); }}
      onClick={e => { e.stopPropagation(); say(''); setEdit({
        element: element ?? { key, name: label, text: '', body: { kind: key === 'purpose' ? 'purpose' : 'vision' }, pictures: [] },
        text, rev: page.rev,
      }); }}>{lead}{words}{end}</button>
      : <span class="vision-value" title={card ? undefined : text || label}>{lead}{words}{end}</span>;
    const keys = <>
      {interactive && !editing && !card && newWrite && <span class="vision-keys">
        <TakeBackKey project={page.project_id} write={newWrite} name={label}/>
        <WhatChanged project={page.project_id} write={newWrite} now={text}/>
      </span>}
      {interactive && !editing && !newWrite && matches && <GoBackKey project={page.project_id} at={key} label={label} before={undo.before?.text} busy={busy} restore={() => void restore()}/>}
    </>;
    if (!card) return <div class="vision-line" key={key} data-vision={key}>
      <span class="vision-label">{label}</span>{value}{keys}
    </div>;
    if (key === 'purpose') return <div class="vision-line purpose-aim" key={key} data-vision={key}>{value}{keys}</div>;
    return <div class="vision-line craft-fact" key={key} data-vision={key} data-new={(!!newWrite && !!element) || undefined}>
      <span class="craft-label vision-label">{element && <WriterMark author={element.author} fresh={!!newWrite}/>}{label}<DeliveryRings page={page} at={key}/></span>
      {value}{keys}
    </div>;
  };
  if (card) return <div ref={lines} class="vision-lines purpose-face" aria-label="Vision lines">
    {line(...fields[0])}
    <div class="craft-columns">{fields.slice(1).map(([key, label]) => line(key, label))}</div>
    {!edit && error && <Refused>{error}</Refused>}
  </div>;
  return <div ref={lines} class="vision-lines" aria-label="Vision lines">
    {fields.map(([key, label]) => line(key, label))}
    {!edit && error && <Refused>{error}</Refused>}
  </div>;
}
