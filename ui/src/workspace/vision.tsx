// “Vision and Build”. The card and the Vision stage read the same four plan entries. “Realignment”: a line an agent
// wrote holds at once with the agent's mark and a new sign; the person edits any line in place, takes an agent's new
// line back, or goes back on a line of their own. Nothing here is taken or agreed.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { PlanElement, PlanPage, SeenWrite } from '../../../core/proto/protocol.ts';
import { serves } from '../page.ts';
import { Drawing } from '../drawings/index.tsx';
import { Refused } from '../signs/index.tsx';
import { changePlan, planFor, write, writePlan } from './plan-reader.ts';
import { AuthorMark, NewSign, TakeBackKey, WhatChanged } from './authored.tsx';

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
  // “Signs”. A group of lines arriving together shares one flash. Each
  // changed line keeps its own mark when the person comes back to the card.
  const firstInRevision = new Map<number, string>();
  for (const [key] of fields) {
    const arrival = reader.changing.get(key);
    if (arrival && !firstInRevision.has(arrival.revision)) firstInRevision.set(arrival.revision, key);
  }
  return <div ref={lines} class={'vision-lines' + (card ? ' card-lines' : '')} aria-label="Vision lines">
    {fields.map(([key, label]) => {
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
      const lit = !!newWrite || reader.changing.has(key);
      return <div class="vision-line" key={key} data-vision={key}>
        <span class="vision-label">{card && key === 'purpose' && <Drawing name="board"/>}{label}
          {/* Lines that arrived in one revision share one light; the others show the still mark. */}
          {lit && <NewSign project={page.project_id} at={!reader.changing.has(key) || firstInRevision.get(reader.changing.get(key)!.revision) === key ? key : 'still:' + key}/>}</span>
        {editing ? <div class="vision-edit" onPointerDown={e => e.stopPropagation()} onKeyDown={e => {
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
          aria-label={'Edit ' + label} title={text || label}
          onPointerDown={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); }}
          onClick={e => { e.stopPropagation(); say(''); setEdit({
            element: element ?? { key, name: label, text: '', body: { kind: key === 'purpose' ? 'purpose' : 'vision' }, pictures: [] },
            text, rev: page.rev,
          }); }}><AuthorMark author={element?.author}/>{text || '—'}</button>
          : <span class="vision-value" title={text || label}><AuthorMark author={element?.author}/>{text || '—'}</span>}
        {interactive && !editing && !card && newWrite && <span class="vision-keys">
          <TakeBackKey project={page.project_id} write={newWrite} name={label}/>
          <WhatChanged project={page.project_id} write={newWrite} now={text}/>
        </span>}
        {interactive && !editing && !newWrite && matches && <button class="btn" disabled={busy} title={'Restore ' + label} onClick={e => { e.stopPropagation(); void restore(); }}>Go back</button>}
      </div>;
    })}
    {!edit && error && <Refused>{error}</Refused>}
  </div>;
}
