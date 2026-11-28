// Who runs the thought in the Composer's field: one control in its foot, and the list it opens (capture.tsx draws
// both). The owner, of the row of rings with "+3" and its system menu, 2026-11-19: "make this a dropdown maybe but
// styled correctly" (design/ui-directions/NOTES.md §13).
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { AgentHealth } from '../../core/proto/protocol.ts';
import { localChoice } from './model-options.ts';
import { cap } from './capture.tsx';
import { agent, agentName, call, core, openQuestions, page, records, redraw, runs } from './page.ts';
import { shortcut } from './keys.ts';
import { Glyph, I, Key } from './ui.tsx';
import { WeightControl } from './weights.tsx';
import { listed, ring } from './way.ts';

/** More agents than this, and the list has a field that narrows it by what is typed. */
export const FIND_FROM = 6;

/** What every agent's ring says now: how many of its sessions work, and whether one asks or it is signed out. */
function says() {
  const asking = new Set(openQuestions().map((q) => records.sessions.get(q.session_id ?? '')?.agent ?? records.thoughts.get(q.thought_id ?? '')?.agent));
  return new Map([...records.agents.values()].map((a) => [a.id, ring(a, records.thoughts.values(), (id) => asking.has(id))]));
}
/** The agent that runs the thought in the field: a follow-up's session's, else the one picked for this thought, else
 *  the usual one (the `agent` preference). */
export function chosen(session?: string): { a: AgentHealth | undefined; fixed: boolean } {
  const fixed = session ? records.sessions.get(session)?.agent : undefined;
  if (fixed) return { a: records.agents.get(fixed), fixed: true };
  const picked = cap.agent ? records.agents.get(cap.agent) : undefined;
  return { a: picked && runs(picked) && (cap.local || picked.signed_in !== false) ? picked : agent(), fixed: false };
}
/** What an agent's row says of it after its name, in a few words. */
function facts(a: AgentHealth, s: { n: number; s: string }) {
  return [s.n > 0 && `${s.n} working`, s.s === 'asks' && 'one needs you', a.questions === 'terminal' && 'answers in its terminal', a.signed_in === false && 'signed out'].filter(Boolean).join(', ');
}

/** The agent control's key, from anywhere in the Composer (a key no command and no field takes: keys.ts COMMANDS). */
export const AGENT_KEY = '⌘J';

/** Foundry change 13. Name the agent beside its product mark before the task.
 * The menu owns the shortcut and weight. A follow-up keeps its session's agent. */
export function AgentControl({ session }: { session?: string }) {
  const { a, fixed } = chosen(session);
  // Before the core has answered no agent is known: the place the usual one's control takes, empty (parts.css), so that
  // nothing in the row moves when it comes.
  if (!a && !core.in) return <span class="cap-agent" data-starting aria-hidden="true"><Glyph agent="claude" size={16} /><span class="nm">Claude Code</span><I n="chev" /></span>;
  if (!a) return null;
  const s = says().get(a.id) ?? { n: 0, s: '' as const };
  const off = !cap.local && s.s === 'off';
  const displayName = agentName(a.id) + (!fixed && cap.local ? ' on ' + cap.local.model : '');
  const words = (fixed ? 'Session agent: ' : 'Agent for the next task: ') + displayName;
  return (
    <button type="button" class="cap-agent" data-agent={a.id} data-s={s.s || undefined} aria-haspopup={fixed ? undefined : 'listbox'} aria-expanded={fixed ? undefined : cap.agents} aria-disabled={fixed || undefined}
      title={words} aria-label={fixed ? words : `Choose agent, ${displayName}`} aria-keyshortcuts={fixed ? undefined : shortcut(AGENT_KEY)}
      onClick={() => !fixed && open(!cap.agents)}
      onKeyDown={(e) => !fixed && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && (e.preventDefault(), e.stopPropagation(), open(true))}>
      <Glyph agent={a.id} size={16} />
      <span class="nm">{displayName}</span>
      {off && <span class="fix">signed out</span>}
      {!fixed && <I n="chev" />}

    </button>
  );
}

/** Opens or closes the list. Open, it has the keyboard: its field where it has one, else the row of the one chosen. */
export function open(on: boolean) {
  Object.assign(cap, { agents: on, weights: false, findAgent: '' });
  if (on) cap.choosing = false;
  page.focus = on ? '#agent-find, .agent-list [aria-selected=true]' : '#capture-input';
  redraw();
}

function pick(id: string,local?:ReturnType<typeof localChoice>) {
  cap.local=local;
  cap.agent = !local && id === agent()?.id ? undefined : id;
  // The core asks an agent once in its life whether it is signed in: picking it is that moment.
  if (!local) void call('agents.detect', { agents: [id], unchecked: true }).catch(() => {});
  open(false);
}

/** The arrows move from the field through the rows and back; Return in the field takes the first, the browser's
 *  Return and Space press a row; Escape leaves it as it was. */
export function arrows(e: KeyboardEvent) {
  if (e.key === 'Escape') return (e.preventDefault(), e.stopPropagation(), open(false));
  const list = e.currentTarget as HTMLElement, field = list.querySelector<HTMLInputElement>('#agent-find');
  const rows = [...list.querySelectorAll<HTMLElement>('button')];
  if (e.target === field && e.key === 'Enter' && !e.isComposing) return (e.preventDefault(), e.stopPropagation(), rows[0]?.click());
  const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
  if (!step) return;
  e.preventDefault();
  e.stopPropagation();
  const all = field ? [field, ...rows] : rows, at = all.indexOf(document.activeElement as HTMLElement);
  all[(at + step + all.length) % all.length]?.focus({ focusVisible: true });
}

/** The list, in the Composer's foot where the row was, in the family of the chip's list: every usable agent a row (its
 *  ring, its name, what it is working on, that it answers in its terminal, that it is signed out), the one that runs
 *  the thought selected. With more than six a field narrows them by what is typed, a name that begins with it first.
 *  Picking one is for this thought alone; one signed out leads to where it is signed in, and so does the list's last
 *  row while one is. */
export function AgentList({ signIn, weights }: { signIn?: () => void; weights?: boolean }) {
  const agents = [...records.agents.values()], name = (a: AgentHealth) => agentName(a.id);
  const all = listed(agents, name), shown = listed(agents, name, cap.findAgent), on = chosen().a?.id, said = says(), words = cap.findAgent.trim();
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const menu = panel.current;
    const key = menu?.closest('.cap')?.querySelector('.cap-agent');
    if (!menu || !key) return;
    menu.showPopover();
    const pane = key.closest('.project-composer')?.closest('.pane,.main');
    const position = () => {
      const at = key.getBoundingClientRect();
      if (pane) {
        const box = pane.getBoundingClientRect();
        menu.style.maxWidth = Math.max(0,box.width-8)+'px';
        const above = at.top-box.top-8, below = box.bottom-at.bottom-8;
        menu.style.maxHeight = Math.max(0,above,below)+'px';
        menu.style.left = Math.max(box.left+4,Math.min(at.left,box.right-menu.offsetWidth-4))+'px';
        menu.style.top = (above >= menu.offsetHeight || above >= below ? at.top-menu.offsetHeight-4 : at.bottom+4)+'px';
        return;
      }
      menu.style.left = Math.max(4, Math.min(at.left, innerWidth-menu.offsetWidth-4))+'px';
      const above = at.top - menu.offsetHeight - 4;
      const fitsBelow = at.bottom + menu.offsetHeight + 4 <= innerHeight;
      const aboveDraft = !!key.closest('.sheet.bare') && above >= 4;
      menu.style.top = (aboveDraft || !fitsBelow ? Math.max(4, above) : at.bottom + 4) + 'px';
    };
    position();
    const bounds = new ResizeObserver(position);
    bounds.observe(menu); bounds.observe(key); if (pane) bounds.observe(pane);
    addEventListener('resize',position);
    return () => { bounds.disconnect();removeEventListener('resize',position); };
  }, []);
  const out = all.filter((a) => said.get(a.id)?.s === 'off');
  return (
    <div key="agents" ref={panel} popover="auto" onToggle={e=>{if(e.newState==='closed' && cap.agents) open(false);}} class="cap-row cap-list agent-list" data-keys onKeyDown={arrows}
      // A row pressed keeps the keyboard where it is: a WebKit button takes none, and the list would close under it.
      onMouseDown={(e) => !(e.target as HTMLElement).closest('input') && e.preventDefault()}
      onFocusOut={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && cap.agents && ((cap.agents = false), redraw())}>
      <div role="listbox" aria-label="Choose agent" class="agent-options">
      {all.length > FIND_FROM && (
        <label class="cap-find">
          <I n="search" />
          <input id="agent-find" autocomplete="off" spellcheck={false} aria-label="Find an agent" placeholder="Find an agent" value={cap.findAgent}
            onInput={(e) => ((cap.findAgent = e.currentTarget.value), redraw())} />
        </label>
      )}
      {all.flatMap((a) => {
        const s = said.get(a.id) ?? { n: 0, s: '' as const }, more = facts(a, s), off = s.s === 'off';
        const local=localChoice(a.id),label=`${agentName(a.id)} on ${local?.model}`;
        return [shown.includes(a) && (
          <button type="button" role="option" aria-selected={a.id === on && !cap.local} data-agent={a.id} data-s={s.s || undefined}
            title={`${agentName(a.id)}${a.version ? ` ${a.version}` : ''}${more ? `: ${more}` : ''}`}
            onClick={() => (off ? (open(false), signIn?.()) : pick(a.id))}>
            <Glyph agent={a.id} size={16} />
            <span class="agent-name">{agentName(a.id)}</span>{a.id === on && !cap.local && <Key k={AGENT_KEY}/>}
            {more && <em>{more}</em>}
          </button>
        ),local && label.toLowerCase().includes(words.toLowerCase()) && <button type="button" role="option" aria-selected={a.id===on && !!cap.local} data-agent={a.id} data-model={local.model} onClick={()=>pick(a.id,local)}><Glyph agent={a.id} size={16}/><span class="agent-name">{label}</span>{a.id === on && cap.local && <Key k={AGENT_KEY}/>}</button>];
      })}
      {words && !shown.length && !all.some(a => { const local = localChoice(a.id); return local && (name(a) + " on " + local.model).toLowerCase().includes(words.toLowerCase()); }) && <p class="cap-none">No agent by that name.</p>}
      </div>
      {weights && <WeightControl />}
      {out.length > 0 && signIn && (
        <button type="button" class="sign" onClick={() => (open(false), signIn())}><I n="arrow" /><span>{out.some((a) => a.id === on) ? `Sign in to ${agentName(on)}…` : out.length === 1 ? `Sign in to ${agentName(out[0]!.id)}…` : 'Sign in to an agent…'}</span></button>
      )}
    </div>
  );
}
