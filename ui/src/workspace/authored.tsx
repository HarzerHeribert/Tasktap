// “Realignment”, decisions 1 and 2 (docs/build/z0.md). What an agent writes holds at once, carries the agent's own
// mark, and shows a quiet new sign until the person opens the part or selects its card. While the sign stands, one
// situational control takes that write back; the Record line offers the same. Nothing here asks the person anything.
import { useEffect, useState } from 'preact/hooks';
import type { PlanAuthor, ProjectRecord, SeenWrite } from '../../../core/proto/protocol.ts';
import { agentName, call, fail, redraw } from '../page.ts';
import { spell } from '../keys.ts';
import { Arrived } from '../signs/index.tsx';
import { Glyph } from '../ui.tsx';
import { planFor, takeBack } from './plan-reader.ts';

/** The writer's name in words, for titles and accessible names. */
export function authorName(author?: PlanAuthor | null) {
  if (!author) return '';
  return author.kind === 'agent' ? agentName(author.agent) : author.kind === 'helper' ? 'Helper' : 'You';
}

/** An agent's product mark beside what it wrote. The person's own entries and older blocks without a By line carry
 *  nothing. The helper is no product and is named by its word. */
export function AuthorMark({ author }: { author?: PlanAuthor | null }) {
  if (!author || author.kind === 'person') return null;
  const name = authorName(author);
  return (
    <span class="author-mark" title={'Written by ' + name} role="img" aria-label={'Written by ' + name}>
      {author.kind === 'agent' ? <Glyph agent={author.agent} size={14} /> : <span>{name}</span>}
    </span>
  );
}

/** The quiet new sign: the Arrived sign's still mark, lit once when the write arrived in this window. */
export function NewSign({ project, at }: { project: string; at: string }) {
  const reader = planFor(project);
  return <Arrived key={reader.changing.get(at)?.revision ?? 'new'} label="New" arrival={reader.changing.get(at) ?? { revision: 0, seen: true }} />;
}

/** The shortcut that takes back the selected new write. ⌘Z stays the person's own Go back. */
export const TAKE_BACK_KEY = '⌥⌘Z';
export const isTakeBackKey = (e: KeyboardEvent) => e.code === 'KeyZ' && e.altKey && (e.metaKey || e.ctrlKey) && !e.shiftKey;

/** One step back for one write: the core restores the previous block or removes what the write added, if the entry
 *  has not changed since. A refusal says so at the place. */
export async function takeBackWrite(project: string, write: SeenWrite) {
  const page = planFor(project).page;
  if (!page) return;
  try {
    await takeBack(project, write.record, page.rev);
  } catch (e) {
    fail(e);
  } finally {
    redraw();
  }
}

/** The key at the changed place. `write` is the newest unseen write of the entry. */
export function TakeBackKey({ project, write, name }: { project: string; write: SeenWrite; name?: string }) {
  const [busy, wait] = useState(false);
  return (
    <button type="button" class="btn take-back" disabled={busy} title={(name ? 'Take back the change to ' + name : 'Take back') + '  ' + spell(TAKE_BACK_KEY)}
      aria-keyshortcuts="Alt+Meta+Z"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={async (e) => {
        e.stopPropagation();
        wait(true);
        await takeBackWrite(project, write);
        wait(false);
      }}>
      <span>Take back</span><kbd>{spell(TAKE_BACK_KEY)}</kbd>
    </button>
  );
}

// “Record”: a write line keeps the previous block. The sentence of a block is what follows its heading and its
// metadata lines (Key:, By:, Part: and the like) up to the end of the block.
export function blockSentence(block: string) {
  const lines = block.replace(/\r\n/g, '\n').split('\n');
  let i = 0;
  if (lines[0]?.startsWith('#')) i++;
  while (i < lines.length && /^[A-Z][A-Za-z -]*: /.test(lines[i]!)) i++;
  return lines.slice(i).join('\n').trim();
}
const previous = new Map<string, Promise<string | null>>();
/** The entry's sentence before one recorded write, read from the record on request. Null: the write added the entry. */
export function previousSentence(project: string, record: string, at: string): Promise<string | null> {
  const cached = previous.get(record + '\n' + at);
  if (cached) return cached;
  const read = (async () => {
    let before: string | undefined;
    for (let page = 0; page < 20; page++) {
      const lines: { lines: ProjectRecord[]; next: string | null } = await call('plan.record', { project_id: project, before, decisions: false });
      const line = lines.lines.find((l) => l.id === record);
      if (line) {
        const block = line.blocks?.find((b) => b.at === at);
        return block?.previous == null ? null : blockSentence(block.previous);
      }
      if (!lines.next) break;
      before = lines.next;
    }
    throw Error('The record no longer holds this write.');
  })();
  previous.set(record + '\n' + at, read);
  void read.catch(() => previous.delete(record + '\n' + at));
  return read;
}

/** “A changed sentence shows what changed on request.” The key reads the earlier sentence from the record. */
export function WhatChanged({ project, write, now }: { project: string; write: SeenWrite; now: string }) {
  const [shown, show] = useState(false);
  const [was, setWas] = useState<string | null | undefined>();
  const [error, say] = useState('');
  useEffect(() => {
    if (!shown || was !== undefined) return;
    let here = true;
    previousSentence(project, write.record, write.at).then((v) => here && setWas(v), (e) => here && say(e instanceof Error ? e.message : String(e)));
    return () => { here = false; };
  }, [shown, write.record]);
  if (!write.record) return null;
  return (
    <span class="what-changed">
      <button type="button" class="btn" aria-expanded={shown} onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => { e.stopPropagation(); show(!shown); }}>What changed</button>
      {shown && (error ? <span role="alert">{error}</span> : was === undefined ? null : was === null
        ? <span class="change-words">Added</span>
        : <span class="change-words"><del>{was || '—'}</del><ins>{now}</ins></span>)}
    </span>
  );
}
