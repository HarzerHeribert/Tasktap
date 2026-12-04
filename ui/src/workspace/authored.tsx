// An agent’s mark stays lit for a new write. The selected entry and its record can take that write back.
import { useEffect, useState } from 'preact/hooks';
import type { PlanAuthor, PlanPage, SeenWrite } from '../../../core/proto/protocol.ts';
import { fail, redraw } from '../page.ts';
import { spell } from '../keys.ts';
import { Glyph, when } from '../ui.tsx';
import { planFor, takeBack } from './plan-reader.ts';
import { changeAt, changeStatement, nounOf, pictureChange, removes, wordDiff } from './change-words.ts';
import { FacePicture } from './picture.tsx';
import { WriterMark, authorName } from './writer-mark.tsx';
import { type Foretelling, foretell, putBack, sentenceCase, setEarlier, undoLabel, useRecordLine, writerName, writerOfLine } from './outcome.tsx';

// The writer's mark, its name and whether the plan knows the writer live in writer-mark.tsx, the window's one writer's
// mark; AuthorMark is its form in a row of a list.
export { authorName, knownWriter } from './writer-mark.tsx';
/** The writer’s mark carries the visit state. A writer the plan does not know has no mark and no name: the column
 *  stays empty rather than holding a dot or an invented writer (marks, not dots). */
export function AuthorMark({ author, fresh = false }: { author?: PlanAuthor | null; fresh?: boolean }) {
  return <WriterMark author={author} fresh={fresh} row/>;
}

/** The shortcut that takes back the selected new write. ⌘Z stays the person's own Go back. */
export const TAKE_BACK_KEY = '⌥⌘Z';
export const isTakeBackKey = (e: KeyboardEvent) => e.code === 'KeyZ' && e.altKey && (e.metaKey || e.ctrlKey) && !e.shiftKey;

/** One step back for one write: the core restores the previous block or removes what the write added, if the entry
 *  has not changed since. A refusal says so at the place; after the step, the way back stands for a moment. */
export async function takeBackWrite(project: string, write: SeenWrite) {
  const page = planFor(project).page;
  if (!page) return;
  const noun = nounOf(page, write.at);
  try {
    const receipt = await takeBack(project, write.record);
    putBack(project, receipt.record, write.added ? sentenceCase(noun) + ' removed' : 'Change undone', write.added ? 'Put back the ' + noun : 'Put back the change');
  } catch (e) {
    fail(e);
  } finally {
    redraw();
  }
}

/** What an entry holds now: its sentence, and the element or board item it is. */
function entryNow(page: PlanPage | undefined, key: string) {
  const element = page?.items.find((i) => i.element.key === key)?.element;
  const item = page?.board?.find((i) => i.key === key);
  return { sentence: element?.text ?? item?.pin?.says ?? '', element, item, author: element?.author ?? item?.pin?.author };
}

/** The key at the changed place. `write` is the newest unseen write of the entry. An added entry's key removes it; a
 *  changed entry's key undoes the writer's change. While the pointer or the keyboard is on it, the entry shows as about
 *  to go, or its earlier sentence stands where it will return. */
export function TakeBackKey({ project, write, name }: { project: string; write: SeenWrite; name?: string }) {
  const [busy, wait] = useState(false);
  const page = planFor(project).page;
  const noun = nounOf(page, write.at), now = entryNow(page, write.at);
  const line = useRecordLine(project, write.record);
  const here = line?.blocks?.filter((b) => b.at === write.at) ?? [];
  const was = !write.added && here.length ? changeAt(here, now).was : undefined;
  useEffect(() => {
    setEarlier(project, write.at, was);
    return () => setEarlier(project, write.at, undefined);
  }, [project, write.at, was]);
  const label = write.added ? 'Remove this ' + noun : undoLabel(writerName(now.author));
  const outcome = (): Foretelling => {
    const keys = [...new Set([write.at, ...(line?.blocks ?? []).map((b) => b.at)])];
    return keys.map((k) => {
      const blocks = line?.blocks?.filter((b) => b.at === k) ?? [];
      return [k, (blocks.length ? removes(blocks) : write.added) ? 'leaves' : 'returns'];
    });
  };
  const thing = name ?? now.sentence;
  return (
    <button type="button" class="btn take-back" disabled={busy} data-outcome-key={write.added ? 'leaves' : 'returns'}
      title={(write.added ? 'Removes ' + (thing ? '“' + thing + '”' : 'this ' + noun) : was !== undefined ? 'Brings back “' + was + '”' : 'Brings back the ' + noun + ' as it was') + '  ' + spell(TAKE_BACK_KEY)}
      aria-keyshortcuts="Alt+Meta+Z"
      {...foretell(outcome)}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={async (e) => {
        e.stopPropagation();
        wait(true);
        await takeBackWrite(project, write);
        wait(false);
      }}>
      <span>{label}</span><kbd>{spell(TAKE_BACK_KEY)}</kbd>
    </button>
  );
}

const DAY = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
/** “What changed” as a real comparison, in the craft manner: a head with the writer's mark, whose change and to what in
 *  one statement and when, under the keys that stand at its head (the undo key among them); then the material in
 *  wells: a changed sentence once, whole and wrapped, with only the words that differ marked; a picture put in the
 *  place of another, the one before and the one now side by side, the old one stepped back. A write that added the
 *  entry has nothing to compare. */
export function WhatChanged({ project, write, now }: { project: string; write: SeenWrite; now: string }) {
  const [shown, show] = useState(false);
  const line = useRecordLine(project, write.record);
  if (!write.record || write.added) return null;
  const page = planFor(project).page, entry = entryNow(page, write.at);
  const blocks = line?.blocks?.filter((b) => b.at === write.at) ?? [];
  const change = line ? changeAt(blocks, { ...entry, sentence: now }) : undefined;
  const statement = line && change && changeStatement(writerOfLine(line.who), nounOf(page, write.at), change);
  const pictures = change?.aspects.includes('picture') ? pictureChange(blocks, entry) : undefined;
  const agent = entry.author?.kind === 'agent' && entry.author.agent ? entry.author.agent : line && !['you', 'helper', 'outside', 'external'].includes(line.who) ? line.who : undefined;
  const picture = (file: string, sentence: string) => <FacePicture project={project} inspect={write.at} neighbours={pictures && [{ file: pictures.was, sentence: change?.was ?? now }, { file: pictures.now, sentence: now }]} picture={{ file, sentence }} rev={page?.rev ?? 0} />;
  return (
    <span class="what-changed">
      <button type="button" class="btn" aria-expanded={shown} onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => { e.stopPropagation(); show(!shown); }}>{shown ? 'Hide what changed' : 'Show what changed'}</button>
      {shown && line === null && <span class="change-panel" role="alert">The record no longer holds this write.</span>}
      {shown && statement && change && line && (
        <span class="change-panel" role="group" aria-label={statement} onPointerDown={(e) => e.stopPropagation()}>
          <span class="craft-head change-head">
            <span class="craft-tile">{agent && <Glyph agent={agent} size={16} />}</span>
            <span class="craft-said"><span class="craft-statement change-heading">{statement}</span>
              <span class="craft-facts"><span>{DAY.format(line.when)}</span><span>{when(line.when)}</span></span></span>
          </span>
          {change.was !== undefined && <span class="craft-well change-well"><span class="change-words">{wordDiff(change.was, now).flatMap((w, i) =>
            [i ? ' ' : '', w.kind === 'same' ? w.words : w.kind === 'del' ? <del key={i}>{w.words}</del> : <ins key={i}>{w.words}</ins>])}</span></span>}
          {pictures && <span class="craft-well change-pictures">
            <span class="change-picture" data-was=""><span class="change-picture-label">Before</span>{picture(pictures.was, change.was ?? now)}</span>
            <span class="change-picture"><span class="change-picture-label">Now</span>{picture(pictures.now, now)}</span>
          </span>}
        </span>
      )}
    </span>
  );
}
