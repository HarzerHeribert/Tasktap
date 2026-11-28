// “Packages, send-off and results”. The core keeps clean returns at idle.
// The person's Discard reverses a kept result or removes its retained copy.
import { MAX_CREDIT, type Thought } from '../../core/proto/protocol.ts';
import { CallError, uuid7 } from './client.ts';
import { call, client, records, redraw } from './page.ts';
import { Failed } from './signs/index.tsx';
import { Diffstat } from './ui.tsx';

type Changed = Thought & { workdir: NonNullable<Thought['workdir']> };
export const pending = (t: Thought | undefined): t is Changed =>
  !!t && t.workdir?.changes === 'pending' && (t.status === 'done' || t.status === 'failed');
export const hasResultChanges = (t: Thought | undefined): t is Changed =>
  !!t?.workdir && (pending(t) || t.workdir.changes === 'kept' || t.workdir.changes === 'discarded' || !!t.workdir.conflict_files?.length);

export function running(t: Thought) {
  const session = records.sessions.get(t.session_id ?? '');
  const terminal = records.terminals.get(session?.terminal_id ?? '');
  return terminal?.state === 'running' && session?.state !== 'ended' ? terminal : undefined;
}

export const settling = new Map<string, {step:'settling'} | {step:'said'; why:string}>();

export async function discardChanges(t: Thought, stopped = false) {
  if (settling.get(t.id)?.step === 'settling') return;
  settling.set(t.id, {step:'settling'});
  redraw();
  try {
    const attempt = uuid7();
    const deadline = Date.now() + 2000;
    for (;;) {
      try {
        await call('thought.settle', {id:t.id, attempt, keep:false});
        break;
      } catch (error) {
        // The PTY can still be releasing the copy after its stop was acknowledged.
        if (!stopped || !(error instanceof CallError) || error.code !== 'copy_in_use' || Date.now() >= deadline) throw error;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }
    settling.delete(t.id);
  } catch (e) {
    settling.set(t.id, {step:'said', why:e instanceof Error ? e.message : String(e)});
  } finally { redraw(); }
}

export function Status({t}: {t:Changed}) {
  const w = t.workdir;
  if (settling.get(t.id)?.step === 'settling') return <span class="said">Discarding changes…</span>;
  if (w.changes === 'kept') return <span class="said">Kept{w.destination ? ' in '+w.destination : ''}</span>;
  if (w.changes === 'discarded') return <span class="said">Discarded</span>;
  return <Diffstat w={w}/>;
}

export function Told({t}: {t:Changed}) {
  const state = settling.get(t.id);
  return <>
    {!!t.workdir.conflict_files?.length && <Failed class="told">Merge conflict in {t.workdir.conflict_files.map((file,i) =>
      <span key={file}>{i ? ', ' : ''}<code>{file}</code></span>)}.</Failed>}
    {state?.step === 'said' && <Failed class="told">Tasktap could not discard the changes. {state.why}</Failed>}
  </>;
}

// ——— The diff: the files in the reply, the text on its stream ———

export type Line = { k: ' ' | '+' | '-' | '@'; t: string; a?: number; b?: number };
export type FileDiff = { path: string; change: string; lines: Line[]; binary: boolean };
export type Review = { files: { path: string; change: string; insertions: number | null; deletions: number | null }[]; more: number; cut: boolean; parsed: FileDiff[]; shown: number; total: number };

/** Lines a review draws at most; the rest is said, not drawn. */
export const MAX_LINES = 3000;

/** Reads a thought's changes: the list at once, then the diff once its stream has ended, parsed into files and lines.
 *  The whole diff fits the credit granted at once (MAX_DIFF is MAX_CREDIT), so none is granted later. */
export async function review(id: string, update: (r: Review) => void) {
  const chunks: Uint8Array[] = [];
  let ended = () => {};
  const end = new Promise<void>((ok) => (ended = ok));
  const { diff } = await client.changes({ id, credit: MAX_CREDIT }, { ondata: (b) => chunks.push(b.slice()), onclose: () => ended() });
  const base = { files: diff.files, more: diff.more, cut: diff.cut, parsed: [], shown: 0, total: 0 };
  update(base);
  await end;
  update({ ...base, ...parse(new TextDecoder().decode(concat(chunks))) });
}

const concat = (cs: Uint8Array[]) => {
  const out = new Uint8Array(cs.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of cs) (out.set(c, at), (at += c.length));
  return out;
};

/** `git diff` text into files and numbered lines, up to MAX_LINES drawn. */
export function parse(text: string): { parsed: FileDiff[]; shown: number; total: number } {
  const parsed: FileDiff[] = [];
  let f: FileDiff | null = null, a = 0, b = 0, drawn = 0, shown = 0, total = 0;
  let inHunk = false;
  for (const raw of text.split('\n')) {
    if (raw.startsWith('diff --git ')) {
      inHunk = false;
      const m = / b\/(.*)$/.exec(raw);
      parsed.push((f = { path: m?.[1] ?? raw.slice(11), change: 'modified', lines: [], binary: false }));
      continue;
    }
    if (!f) continue;
    if (raw.startsWith('new file')) f.change = 'added';
    else if (raw.startsWith('deleted file')) f.change = 'deleted';
    else if (raw.startsWith('Binary files')) f.binary = true;
    else if (raw.startsWith('@@')) {
      inHunk = true;
      const m = /@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(raw);
      [a, b] = [Number(m?.[1] ?? 0), Number(m?.[2] ?? 0)];
      if (drawn++ < MAX_LINES) f.lines.push({ k: '@', t: raw.replace(/^@@[^@]*@@ ?/, '') });
    } else if (inHunk && /^[ +-]/.test(raw)) {
      const k = raw[0] as ' ' | '+' | '-';
      if (k !== ' ') total++;
      if (drawn++ < MAX_LINES) {
        f.lines.push({ k, t: raw.slice(1), a: k === '+' ? undefined : a, b: k === '-' ? undefined : b });
        if (k !== ' ') shown++;
      }
      if (k !== '+') a++;
      if (k !== '-') b++;
    }
  }
  return { parsed, shown, total };
}
