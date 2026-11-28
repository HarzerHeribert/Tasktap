// “Vision and Build”. The card, stage and first draft read the same four plan
// entries. A proposed line stays a proposal when the person rewords it.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { PlanElement, PlanItem, PlanPage, PlanProposal } from '../../../core/proto/protocol.ts';
import { serves } from '../page.ts';
import { Drawing } from '../drawings/index.tsx';
import { Arrived, Refused } from '../signs/index.tsx';
import { changePlan, planFor, write } from './plan-reader.ts';

const fields = [
  ['purpose', 'Purpose'],
  ['vision/for-whom', 'For whom'],
  ['vision/done-when', 'Done when'],
  ['vision/left-out', 'Left out'],
] as const;

type LineEdit = { compared?: boolean; element: PlanElement; proposal?: string; text: string; rev: number };

// “Powers over the plan”. Remember one edit per line across board and Vision
// tabs. Only the element that was saved can invalidate its own undo.
type SavedLine = { before?:PlanItem; after?:PlanElement; rev:number };
const undoLines = new Map<string,SavedLine>();
export function rememberVisionLine(page:PlanPage, key:string, after:PlanElement|undefined, rev:number) {
  if (!fields.some(([at]) => at === key)) return false;
  undoLines.set(page.project_id+'/'+key,{before:page.items.find(i=>i.element.key===key),after,rev});
  return true;
}
function matchesLine(item: PlanItem | undefined, saved: SavedLine) {
  if (!saved.after) return !item;
  return item?.agreement === 'agreed' && item.element.text === saved.after.text &&
    item.element.name === saved.after.name && JSON.stringify(item.element.pictures) === JSON.stringify(saved.after.pictures);
}

export function VisionLines({page, proposals = [], interactive = true, card = false, onEditing}: {
  page: PlanPage; proposals?: PlanProposal[]; interactive?: boolean; card?: boolean; onEditing?: (active:boolean) => void;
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
    if (restore) requestAnimationFrame(() => row?.querySelector<HTMLButtonElement>('button.vision-value')?.focus({preventScroll:true}));
  };
  const save = async (leave = false) => {
    if (!edit || busy || edit.rev !== page.rev) return;
    setBusy(true);
    say('');
    const {element, proposal, rev} = edit;
    const args = {project_id:page.project_id, if_rev:rev};
    const text = edit.text.trim();
    try {
      if (leave && proposal) await changePlan('plan.leave', {...args, proposal});
      else if (proposal) await changePlan('plan.amend', {...args, proposal, name:element.name, text});
      else {
        const result = await changePlan('plan.change', {...args, edit:write({...element,text})});
        rememberVisionLine(page,element.key,{...element,text},result.rev);
      }
      close();
    } catch (e) {
      say(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  };
  useEffect(() => {
    for (const [key] of fields) {
      const id = page.project_id + '/' + key, undo = undoLines.get(id);
      if (!undo || page.rev === undo.rev) continue;
      const current = page.items.find(i=>i.element.key===key);
      if (!matchesLine(current,undo)) undoLines.delete(id);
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
      const proposed = proposals.find(p => p.edit.kind === 'write' && p.edit.element.key === key);
      const item = page.items.find(i => i.element.key === key);
      const saved = item?.element;
      const historyKey = page.project_id + '/' + key;
      const undo = undoLines.get(historyKey);
      const matches = undo && matchesLine(item,undo);
      const restore = async () => {
        if (!undo || busy || !matches) return;
        setBusy(true); say('');
        try {
          const args = {project_id:page.project_id, if_rev:page.rev};
          if (serves('plan.restore')) await changePlan('plan.restore',{...args,at:key,change_rev:undo.rev});
          else if (!undo.before || undo.before.agreement === 'agreed')
            await changePlan('plan.change',{...args,edit:undo.before ? write(undo.before.element) : {kind:'remove',at:key}});
          else throw Error('This core cannot restore the earlier agreement for '+label+'.');
          undoLines.delete(historyKey);
        } catch (e) { say(e instanceof Error ? e.message : String(e)); }
        finally { setBusy(false); }
      };
      const element = proposed?.edit.kind === 'write' ? proposed.edit.element : saved;
      const text = element?.text ?? '';
      const editing = edit?.element.key === key;
      const arrival = reader.changing.get(key);
      const sign = arrival && firstInRevision.get(arrival.revision) !== key ? {...arrival, seen:true} : arrival;
      return <div class="vision-line" key={key} data-vision={key} data-proposal={proposed?.id}
        data-pointed-entry={proposed && reader.review === proposed.id || undefined}>
        <span class="vision-label">{card && key === 'purpose' && <Drawing name="board"/>}{label}{sign && <Arrived key={sign.revision} arrival={sign}/>}</span>
        {editing ? <div class="vision-edit" onPointerDown={e => e.stopPropagation()} onKeyDown={e => {
          e.stopPropagation();
          if (e.isComposing) return;
          if (e.key === 'Escape') { e.preventDefault(); if (!busy) close(); }
          if (e.key === 'Enter' && e.target === field.current && !e.shiftKey) {
            e.preventDefault(); if (edit.text.trim() && edit.rev === page.rev) void save();
          }
        }}>
          <textarea rows={1} ref={field} aria-label={label} value={edit.text} disabled={busy}
            onInput={e => setEdit({...edit, text:e.currentTarget.value})}/>
          {edit.rev !== page.rev ? <Refused>{label} changed while you were editing. <button type="button" class="btn" onClick={() => {
            setEdit({...edit, compared:true, rev:page.rev, element:element ?? edit.element, proposal:proposed?.id});
            field.current?.focus();
          }}>Compare edits</button></Refused> : edit.compared && <div class="edit-comparison"><h3>Current {label.toLowerCase()}</h3><p>{text || '—'}</p></div>}
          {error && <Refused>{error}</Refused>}
          <div class="plan-actions">
            <button class="btn" type="button" disabled={busy || !edit.text.trim() || edit.rev !== page.rev} onClick={() => void save()}>Save</button>
            <button class="btn" type="button" disabled={busy} onClick={close}>Cancel</button>
            {edit.proposal && <button class="btn" type="button" disabled={busy || edit.rev !== page.rev} onClick={() => void save(true)}>Leave</button>}
          </div>
        </div> : interactive && (!proposals.length || element) ? <button type="button" class="vision-value"
          aria-label={'Edit ' + label} title={text || label}
          onPointerDown={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); }}
          onClick={e => { e.stopPropagation(); say(''); setEdit({
            element: element ?? {key, name:label, text:'', body:{kind:key === 'purpose' ? 'purpose' : 'vision'}, pictures:[]},
            proposal:proposed?.id, text, rev:page.rev,
          }); }}>{text || '—'}</button>
          : <span class="vision-value" title={text || label}>{text || '—'}</span>}
        {interactive && !editing && !proposed && matches && <button class="btn" disabled={busy} title={'Restore '+label} onClick={e=>{e.stopPropagation();void restore();}}>Go back</button>}
      </div>;
    })}
    {!edit && error && <Refused>{error}</Refused>}
  </div>;
}
