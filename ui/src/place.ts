// What the Composer's place chooser says (capture.tsx draws it): Auto, a folder, or the Scratchpad, in plain names
// (the owner's decision of 2026-11-21). The chip, closed, is one name; why the task goes there is its tooltip, one
// sentence each. The list, opened, offers the same three, each row's few dim words set apart by a gap, never a dot.
// And the rows of the question Tasktap asks when Auto cannot place a task (question.tsx draws them).
import { SCRATCHPAD } from './client.ts';

/** Why the task in the field goes where it goes (capture.tsx `where`). */
export type Icon = 'arrow' | 'folder' | 'pad' | 'term' | 'plus' | 'search' | 'later';
export type Row = {to:string;mark:Icon;name:string;dim:string[]};
export function rows(o:{open:{id:string;name:string;kind:string}[];moving:boolean}):Row[]{
  const list=o.open.filter(p=>p.kind==='folder').map((p):Row=>({to:p.id,mark:'folder',name:p.name,dim:[]}));
  list.push({to:'add',mark:'plus',name:'Open a folder…',dim:[]});
  if(!o.moving) list.push({to:'later',mark:'later',name:'For later',dim:[]});
  return list;
}

/** A task's words where a name or a tooltip carries them: the first 300 characters, then an ellipsis. */
export const short = (text: string) => ([...text].length <= 300 ? text : `${[...text].slice(0, 300).join('')}…`);

const OPEN_FOLDER = 'Open or create a folder…';

/** A row of the question Tasktap asks when Auto cannot place a task: `at` is a place's index among the question's own
 *  (`places`, `notes`), which answering with it chooses; the person's own answers have none. `dim`: why it is
 *  offered, in the dim tone after its name (nothing for a name the task says); `title`: what sending it there does. */
export type Asked = { does: 'reply' | 'create' | 'place' | 'session' | 'folder' | 'scratch' | 'other' | 'later'; name: string; mark: Icon; dim: string; title?: string; at?: number };
/** The question's rows, each on its number from 1 (NOTES §13). A follow-up whose session's agent asks its own question
 *  as it starts leads with an answer to it in the task's words, where that question takes free words (`reply`, the
 *  agent's name; core state.rs `ask_again`): nothing is ever typed there but on this key. A new project a model
 *  proposed (`create`) leads, with its place in the dim tone: "New project tide-notes", or the folder by its name
 *  where that is there already. With
 *  places its words name or clearly describe (the core's, three at most): those, then Another project…, the
 *  Scratchpad and Keep for later. With none: Open or create a folder… first, then the Scratchpad, Another project…
 *  where Tasktap knows any project (`known`), and Keep for later. Whether a project is open in Tasktap is no reason to
 *  choose it: only its tooltip says that sending opens it. */
export function asked(o: { places: { name: string; why: string; fresh: boolean; session: boolean }[]; known: boolean; create?: { name: string; place: string; exists: boolean } | null; reply?: string | null }): Asked[] {
  const other: Asked = { does: 'other', name: 'Another project…', mark: 'search', dim: '' };
  const own: Asked[] = [{ does: 'scratch', name: SCRATCHPAD, mark: 'pad', dim: '' }, { does: 'later', name: 'Keep for later', mark: 'later', dim: '' }];
  const c = o.create;
  const lead: Asked[] = [
    ...(o.reply ? [{ does: 'reply' as const, name: `Answer ${o.reply}'s question with these words`, mark: 'term' as const, dim: '',
      title: `The task's words go to ${o.reply} as your answer to its question.` }] : []),
    ...(c ? [{ does: 'create' as const, name: c.exists ? c.name : `New project ${c.name}`, mark: (c.exists ? 'folder' : 'plus') as Icon, dim: `in ${c.place}`,
      title: c.exists ? `Sending the task opens the folder ${c.name} in ${c.place}.` : `Sending the task makes the folder ${c.name} in ${c.place} and starts the task there.` }] : []),
  ];
  if (!o.places.length) return [...lead, { does: 'folder', name: OPEN_FOLDER, mark: 'plus', dim: '' }, own[0]!, ...(o.known ? [other] : []), own[1]!];
  const places = o.places.map((p, at): Asked => ({ does: p.session ? 'session' : 'place', name: p.name, mark: p.session ? 'term' : 'folder', dim: p.why, at,
    ...(p.fresh ? { title: `Sending the task opens ${p.name}.` } : {}) }));
  return [...lead, ...places.slice(0, 6 - lead.length), other, ...own];
}

/** The rows of "Another project…", each on its number from 1: the projects its field finds (with nothing typed, those the
 *  task's own words found, less the places the question already showed: `shown`, by their keys), and, last in every
 *  case, "Open or create a folder…", so a project Tasktap does not know is reached from the field. */
export type Else<T> = { does: 'place'; name: string; found: T } | { does: 'folder'; name: string };
export function elsewhere<T extends { key: string; name: string }>(o: { found: T[]; shown: string[]; typed: boolean }): Else<T>[] {
  const left = o.found.filter((f) => o.typed || !o.shown.includes(f.key));
  return [...left.map((found): Else<T> => ({ does: 'place', name: found.name, found })), { does: 'folder', name: OPEN_FOLDER }];
}
