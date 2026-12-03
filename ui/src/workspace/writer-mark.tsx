// “Craft”: whose words these are, as a mark (docs/build/craft-board.md). The window's one writer's mark. An agent
// shows its own mark; an agent that wrote from outside Tasktap without a name, the prompt of a terminal; the person, a
// figure. Read, the mark is quiet; new since the person last looked, it is lit. On a surface (a tile, a label, a well:
// the part's card, the purpose, an opened note, the Record's runs, an entry on a part's canvas) it takes the colour it
// stands in. In a row of a list (`row`: the Rules, the Document, the List, a docked entry) it is the agent's mark at 14 px,
// lit and glowing while new, and none for the person's own words or a writer the plan does not know (marks, not dots).
import type { PlanAuthor } from '../../../core/proto/protocol.ts';
import { agentName } from '../page.ts';
import { Glyph } from '../ui.tsx';
import './writer-mark.css';

/** The writer's name in words, for titles and accessible names. */
export function authorName(author?: PlanAuthor | null) {
  if (!author) return 'Unknown agent';
  return author.kind === 'agent' ? (author.agent?.trim() ? agentName(author.agent) : 'Unknown agent') : author.kind === 'helper' ? 'Helper' : 'You';
}

/** A writer the plan names: the person, the helper, or an agent with a name. An entry written before writers were
 *  recorded, or by an outside writer that gave none, has no known writer. */
export function knownWriter(author?: PlanAuthor | null): author is PlanAuthor {
  if (!author) return false;
  if (author.kind !== 'agent') return true;
  const id = author.agent?.trim().toLowerCase();
  return !!id && id !== 'external' && id !== 'unknown';
}

/** A Record line's speaker (`you`, `helper`, `outside` or an agent's id) as a writer. */
export const writerOfWho = (who: string): PlanAuthor =>
  who === 'you' ? { kind: 'person' } : who === 'helper' ? { kind: 'helper' } : { kind: 'agent', agent: who === 'outside' ? 'external' : who };

/** A line glyph of the manner, 16 by 16, drawn in the colour it stands in. */
function Line({ d, label }: { d: string; label?: string }) {
  return <svg class="craft-glyph" viewBox="0 0 16 16" aria-hidden={label ? undefined : 'true'} aria-label={label} role={label ? 'img' : undefined}><path d={d} /></svg>;
}
/** What a pinned entry is, as its tile's glyph: a note (words, a link, a pinned text) or a file. */
export const NoteGlyph = () => <Line d="M4 2.4h5l3 3v8.2H4zM9 2.4v3h3M6 8.6h4M6 10.8h3" />;
export const FileGlyph = () => <Line d="M4 2.4h5l3 3v8.2H4zM9 2.4v3h3M6.2 9.2l-1 1 1 1M9.8 9.2l1 1-1 1" />;

const outsider = (author?: PlanAuthor | null) => !author || (author.kind === 'agent' && !knownWriter(author));

/** The writer's mark, of `author` or of a Record line's speaker `who`: quiet when read, lit when new since the person
 *  last looked. `label`: the mark names its writer (a holder that names the writer itself passes false). */
export function WriterMark({ author, who, fresh = false, row = false, label = true }: {
  author?: PlanAuthor | null; who?: string; fresh?: boolean; row?: boolean; label?: boolean;
}) {
  const writer = author ?? (who !== undefined ? writerOfWho(who) : undefined);
  if (row) {
    if (writer?.kind === 'person' || !knownWriter(writer)) return null;
    const text = 'Written by ' + authorName(writer) + (fresh ? ', new since your last visit' : ', seen');
    return <span class="author-mark" data-new={fresh || undefined} title={text} role="img" aria-label={text}>
      <Glyph agent={writer.kind === 'helper' ? 'own' : writer.agent || 'unknown'} size={14}/>
    </span>;
  }
  const name = outsider(writer) ? 'an agent outside Tasktap' : authorName(writer);
  const text = 'Written by ' + name + (fresh ? ', new since your last visit' : '');
  return (
    <span class="writer-mark" data-new={fresh || undefined} role={label ? 'img' : undefined} aria-label={label ? text : undefined} title={label ? text : undefined}
      aria-hidden={label ? undefined : 'true'}>
      {writer?.kind === 'person'
        ? <svg class="craft-glyph" viewBox="0 0 16 16" data-writer="you" aria-hidden="true"><circle cx="8" cy="5.4" r="2.6" stroke-width="1.4"/><path d="M3.2 13.6c.8-2.7 2.6-4 4.8-4s4 1.3 4.8 4" stroke-width="1.4"/></svg>
        : outsider(writer)
          ? <svg class="craft-glyph" viewBox="0 0 16 16" data-writer="outside" aria-hidden="true"><path d="M3 4.6l3.2 3.2L3 11M8.2 11.6h4.8"/></svg>
          : <Glyph agent={writer!.kind === 'helper' ? 'own' : (writer as { agent: string }).agent} size={16} />}
    </span>
  );
}
