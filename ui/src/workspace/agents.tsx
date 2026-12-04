import { Usage, useUsage } from './usage.tsx';
import { Failed, Loading, Refused } from '../signs/index.tsx';
// Settings › Agents: the agents this Mac has, however many. First, which of those that can run now starts new tasks,
// and which agent fills each role. Then the installed agents, each one row: its mark, its name, its start command as
// an inline monospace field (the agent's default program in the quiet tone when unset), its version in the quiet tone,
// and the fold arrow that opens Usage, Account and Questions (only rows with a value are shown). The ones that are not
// installed are folded into one line at the end, without a start command field, together with removed own agents.
//
// No agent's program runs as the app starts. Opening this section has the core ask those it has not asked in its
// life whether they are signed in, as giving an agent its first thought does (calls.rs `look`); "Check now" asks
// every one.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { AgentHealth, OwnAgent } from '../../../core/proto/protocol.ts';
import { HERE } from '../system.ts';
import { Glyph, I, ago } from '../ui.tsx';
import { agentState, ownAgentLacks } from '../way.ts';
import { roleAgent, roleOptions } from './role-agents.ts';
import { MenuChip, Choice, Row, setPref, taking } from './form.tsx';
import { LOOSE, agent, call, dismiss, fail, newTerminal, pref, records, redraw, runs, sentence } from './model.ts';

/** What is typed into a terminal to sign an agent in. */
const signIn: Record<string, string> = { claude: 'claude', codex: 'codex login', agy: 'agy', pi: 'pi', opencode: 'opencode auth login' };
/** Signs in to an agent in a terminal of its own, where its row's Sign in goes; an agent with no sign-in of that kind has none. */
export const canSignIn = (a: AgentHealth) => !!signIn[a.id];
export const signInTo = (a: AgentHealth) => (dismiss(), newTerminal(LOOSE, { title: `Sign in to ${a.name}`, type: signIn[a.id] }));

const up = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const looking = { on: false, error: false };
function look(again = false) {
  if (looking.on) return;
  looking.on = true; looking.error = false;
  call('agents.detect', { unchecked: !again }).catch(() => { looking.error = true; }).then(() => ((looking.on = false), redraw()));
  redraw();
}

/** An id for an agent the person adds: `own-` and ten letters and digits, never changed afterwards. */
const mint = () => `own-${[...crypto.getRandomValues(new Uint8Array(10))].map((b) => (b % 36).toString(36)).join('')}`;

/** Writes the person's own agents as they are now; the core says in a sentence what one of them lacks. */
const keepOwn = (all: OwnAgent[]) => call('put', { c: 'prefs', id: 'own_agents', patch: all });

/** How the person starts one of Tasktap's agents their own way (`agent_commands`): empty where Tasktap starts it its own
 *  way. It applies to the starts the core makes itself; what is typed in a shell, Sign in's too, is the shell's. */
const commandOf = (id: string) => pref('agent_commands').find((c) => c.agent === id)?.command ?? '';
/** Writes the command of `a` as typed, or none for an empty field: the core's sentence for one it refuses, else none. Its
 *  length is counted in bytes, as the core counts it. */
function keepCommand(a: AgentHealth, typed: string): Promise<string> {
  const command = typed.trim(), rest = pref('agent_commands').filter((c) => c.agent !== a.id);
  if (new TextEncoder().encode(command).length > 2000) return Promise.resolve(sentence(`The command of ${a.name} is too long, or not one line`));
  return call('put', { c: 'prefs', id: 'agent_commands', patch: command ? [...rest, { agent: a.id, command }] : rest })
    .then(() => '', (e: Error) => sentence(e.message));
}

const NAME = 'Name shown in Tasktap', COMMAND = 'Command that runs it';
/** The form for an agent of the person's own, new (`at` null) or one of theirs to change or remove. What the form lacks
 *  is refused at the field it is about (the name, or the command), which shakes once; what the core refuses as it keeps
 *  the agent is said at the keys that asked it. */
function Own({ at, done }: { at: OwnAgent | null; done: () => void }) {
  const [name, setName] = useState(at?.name ?? ''), [command, setCommand] = useState(at?.command ?? '');
  const [error, say] = useState<{ at: 'name' | 'command' | 'keys'; said: string } | null>(null);
  const own = pref('own_agents');
  const keep = (all: OwnAgent[]) => keepOwn(all).then(done, (e: Error) => say({ at: 'keys', said: sentence(e.message) }));
  const save = () => {
    const lacks = ownAgentLacks(name, command);
    // The name is checked first: what is said of a good name with a good command is said of the name.
    if (lacks) return say({ at: ownAgentLacks(name, 'program {prompt}') ? 'name' : 'command', said: sentence(lacks) });
    void keep(at ? own.map((o) => (o.id === at.id ? { ...o, name, command } : o)) : [...own, { id: mint(), name, command, removed: false }]);
  };
  const enter = (e: KeyboardEvent) => e.key === 'Enter' && !e.isComposing && (e.preventDefault(), save());
  // Opened by a click on Add or Change, the keyboard is in its first field: the button that had it is gone. Before the
  // window is drawn, so the keyboard is never on the page in between.
  useLayoutEffect(() => document.getElementById('own-name')?.focus(), []);
  const refused = (field: 'name' | 'command') => error?.at === field && <Refused class="hint">{error.said}</Refused>;
  return (
    <div class="ag-own" role="group" aria-label={at ? `Change ${at.name}` : 'Add an agent'}>
      <Row name={NAME} hint={error?.at === 'name' ? undefined : 'Shown wherever you choose who runs a task, and on the work the agent has done.'}>
        <input class="text" id="own-name" aria-label={NAME} spellcheck={false} autocomplete="off" maxLength={40} value={name} data-refused={error?.at === 'name'}
          onInput={(e) => (setName(e.currentTarget.value), say(null))} onKeyDown={enter} />
        {refused('name')}
      </Row>
      <Row name={COMMAND} hint={error?.at === 'command' ? undefined : <>Put <code>{'{prompt}'}</code> where the command takes the task. Tasktap records the exit status. Read the terminal output for the outcome.</>}>
        <input class="text wide" aria-label={COMMAND} placeholder="goose run -t {prompt}" spellcheck={false} autocomplete="off" maxLength={2000} value={command} data-refused={error?.at === 'command'}
          onInput={(e) => (setCommand(e.currentTarget.value), say(null))} onKeyDown={enter} />
        {refused('command')}
      </Row>
      <Row name="">
        <button type="button" class="btn" onClick={save}>{at ? 'Save' : 'Add'}</button>
        <button type="button" class="btn" onClick={done}>Cancel</button>
        {at && <button type="button" class="btn" onClick={() => void keep(own.map((o) => (o.id === at.id ? { ...o, removed: true } : o)))}>Remove</button>}
        {error?.at === 'keys' && <Failed as="span" class="v">{error.said}</Failed>}
      </Row>
    </div>
  );
}

/** One agent row: mark, name, inline start command field (when installed or configured), version, and fold arrow for
 *  Usage, Account and Questions. Enter or leaving the field keeps the command; Escape restores the earlier valid one;
 *  a refused command keeps the earlier valid one and states what was refused inside the row. */
function AgentRow({ a, usage, open, onToggle, editing, onEdit, onCloseEdit }: {
  a: AgentHealth;
  usage: ReturnType<typeof useUsage>;
  open: boolean;
  onToggle: () => void;
  editing: OwnAgent | null;
  onEdit: (btn: HTMLButtonElement) => void;
  onCloseEdit: () => void;
}) {
  const saved = a.own ? '' : commandOf(a.id);
  const [draft, setDraft] = useState(saved);
  const [why, say] = useState('');
  const lastSaved = useRef(saved);
  const attempted = useRef(saved);
  if (lastSaved.current !== saved) {
    lastSaved.current = saved;
    attempted.current = saved;
    setDraft(saved);
  }
  const off = runs(a) && a.signed_in === false, on = runs(a) && !off;
  const fails = a.supported && a.command_fails ? sentence(a.command_fails) : '';
  const state = a.own && runs(a) ? '' : agentState(a, looking.on, ago(a.checked));
  const mine = a.own || (a.supported && !!saved);
  const wants = fails || (!on && !off && mine ? up(state) : '');
  const hasField = !a.own && a.supported && !!a.program && (runs(a) || !!saved);
  const hasUsage = !!usage.error || usage.rows.some((v) => v.agent === a.id);
  const questions = a.questions === 'terminal' || a.permissions === 'terminal' ? 'In its terminal' : '';
  const hasDetails = hasUsage || !!a.identity || !!questions;

  const commit = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === saved) {
      if (raw !== saved) setDraft(saved);
      attempted.current = saved;
      if (why) say('');
      return;
    }
    attempted.current = raw;
    void keepCommand(a, raw).then((err) => {
      if (err) {
        say(err);
      } else {
        say('');
        setDraft(trimmed);
        lastSaved.current = trimmed;
        attempted.current = trimmed;
      }
    });
  };

  return (
    <>
      <div class="line ag" data-s={on || off || mine ? undefined : 'none'} data-agent={a.id}>
        <span class="ag-n"><Glyph agent={a.id} tone={on ? undefined : 'quiet'} /><span class="t" title={a.name}>{a.name}</span></span>
        <span class="ag-v">
          {hasField ? (
            <input
              id={'command-' + a.id}
              class="ag-cmd"
              aria-label={`Command that starts ${a.name}`}
              title={draft || a.program}
              placeholder={a.program}
              spellcheck={false}
              autocomplete="off"
              maxLength={2000}
              value={draft}
              data-refused={!!why}
              onInput={(e) => setDraft(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.isComposing) return;
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commit(e.currentTarget.value);
                } else if (e.key === 'Escape' && (draft !== saved || why)) {
                  e.preventDefault();
                  e.stopPropagation();
                  setDraft(saved);
                  attempted.current = saved;
                  say('');
                }
              }}
              onBlur={(e) => {
                if (e.currentTarget.value !== attempted.current) commit(e.currentTarget.value);
              }}
            />
          ) : (
            <span class="x" title={a.version ?? undefined}>{a.version}</span>
          )}
          <span class="acts">
            {hasField && a.version && <span class="x ag-ver" title={a.version}>{a.version}</span>}
            {off && <span class="x warn">Signed out</span>}
            {off && canSignIn(a) && <button type="button" class="btn" onClick={() => signInTo(a)}>Sign in</button>}
            {!hasField && wants && (fails ? <Failed as="span" class="x">{wants}</Failed> : <span class="x warn" title={wants}>{wants}</span>)}
            {a.own && <button type="button" class="btn" onClick={(e) => onEdit(e.currentTarget)}>Change</button>}
          </span>
          {hasDetails ? (
            <button type="button" class="ib chev" aria-expanded={open} aria-label={`${a.name} details`} onClick={(e) => (taking(e), onToggle())}><I n="chev" /></button>
          ) : <span />}
        </span>
        {why && <Refused class="ag-note">{why}</Refused>}
        {!why && hasField && wants && (fails ? <Failed as="span" class="ag-note">{wants}</Failed> : <span class="ag-note warn">{wants}</span>)}
      </div>
      {editing && <Own key={a.id} at={editing} done={onCloseEdit} />}
      {open && hasDetails && (
        <div class="ag-d" data-agent={a.id}>
          {hasUsage && <Row name="Usage"><Usage agent={a.id} usage={usage} expanded /></Row>}
          {a.identity && <Row name="Account"><span class="v">{a.identity}</span></Row>}
          {questions && <Row name="Questions"><span class="v">{questions}</span></Row>}
        </div>
      )}
    </>
  );
}

export function AgentsPane() {
  const usage = useUsage();
  useEffect(() => look(), []);
  // The form: closed, open for a new agent (''), or for one of the person's own by its id. The rows opened by their
  // chevron: none to begin with, and none remembered.
  const [form, setForm] = useState<string | null>(null), [folded, fold] = useState(true), [opened, openRows] = useState<string[]>([]);
  const agents = [...records.agents.values()];
  const returnTo = useRef<HTMLButtonElement | null>(null);
  const addKey = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (form === null && returnTo.current) {
      (returnTo.current.isConnected ? returnTo.current : addKey.current)?.focus();
      returnTo.current = null;
    }
  }, [form]);
  if (!agents.length && looking.on) return <Loading label="Finding agents" />;
  const usual = agent()?.id, own = pref('own_agents');
  // Here, or the person's own, or started their own way: such a one stays in sight where its program is missing, to be
  // changed.
  const mine = (a: AgentHealth) => a.own || (a.supported && !!commandOf(a.id));
  const here = agents.filter((a) => runs(a) || mine(a)), rest = agents.filter((a) => !runs(a) && !mine(a));
  // The person's own that they removed: no agents any more, and kept by name for what they ran.
  const gone = own.filter((o) => o.removed);
  const row = (a: AgentHealth) => (
    <AgentRow
      key={a.id}
      a={a}
      usage={usage}
      open={opened.includes(a.id)}
      onToggle={() => openRows(opened.includes(a.id) ? opened.filter((x) => x !== a.id) : [...opened, a.id])}
      editing={form === a.id ? own.find((o) => o.id === a.id) ?? null : null}
      onEdit={(btn) => { returnTo.current = btn; setForm(a.id); }}
      onCloseEdit={() => setForm(null)}
    />
  );
  const can = agents.filter((a) => runs(a) && a.signed_in !== false);
  return (
    <>
      {can.length > 0 && <Row name="New tasks start with" hint="For a single task, choose a different agent where you write the task. Local agent models are set in Models.">
        <Choice name="New tasks start with" value={usual ?? ''} all={can.map((a): [string, string] => [a.id, a.name])} set={(id) => setPref({ id: 'agent', patch: id })} />
      </Row>}
      {([['draw','Draws the plan'],['challenge','Challenges the plan'],['build','Builds packages'],['check','Checks the result']] as const).map(([role,label]) => {
        const current=roleAgent(role);
        const other=role==='draw' ? roleAgent('challenge').agent : role==='challenge' ? roleAgent('draw').agent : null;
        const options=roleOptions().filter(o=>role!=='check' || ['codex','claude'].includes(o.value.split('/')[0]!));
        const save = (value:string) => {
          const roles = {...pref('agent_roles'),[role]:value};
          if (value.split('/')[0]===other) roles[role==='draw'?'challenge':'draw']=current.value;
          setPref({id:'agent_roles',patch:roles});
        };
        return <Row name={label} key={role} class="agent-role"><MenuChip name={label} label={current.label} value={current.value} options={options}
          mark={<Glyph agent={current.agent} size={14}/>} choose={save}/></Row>;
      })}
      <div class="list">
        {here.map(row)}
        {rest.length + gone.length > 0 && (
          <button type="button" class="line fold-l" aria-expanded={!folded} onClick={() => fold(!folded)}>
            <span class="ag-n"><I n="chev" /><span class="t">{rest.length ? `Not on ${HERE}` : 'Removed'}</span></span>
            <span class="x">{rest.length + gone.length}</span>
          </button>
        )}
        {!folded && rest.map(row)}
        {!folded && gone.map((o) => (
          <div class="line ag" data-s="none" data-agent={o.id}>
            <span class="ag-n"><Glyph agent={o.id} tone="quiet" /><span class="t">{o.name}</span></span>
            <span class="ag-v">
              <span class="x">Removed</span>
              <span class="acts">
                <button type="button" class="btn" onClick={() => void keepOwn(own.map((x) => (x.id === o.id ? { ...x, removed: false } : x))).catch(fail)}>Add back</button>
                <button type="button" class="btn" onClick={() => void keepOwn(own.filter((x) => x.id !== o.id)).catch(fail)}>Forget</button>
              </span>
              <span />
            </span>
          </div>
        ))}
        {form === '' ? <Own key="new" at={null} done={() => setForm(null)} /> : (
          <button type="button" class="line fold-l" ref={addKey} onClick={e => { returnTo.current = e.currentTarget; setForm(''); }}>
            <span class="ag-n"><I n="plus" /><span class="t">Add your own agent</span></span>
          </button>
        )}
      </div>
      <Row name="Check which agents are signed in" hint="Each agent is asked once after Tasktap starts, when you first open Agents or give an agent a task; Check now asks all again.">
        {looking.error && <Failed as="span" class="v">Tasktap could not check the agents.</Failed>}
        {/* Quiet while it asks, and keeps the keyboard: a disabled key would drop it to the page. */}
        <button type="button" class={looking.on ? 'btn is-off' : 'btn'} aria-disabled={looking.on} onClick={() => look(true)}>Check now</button>
      </Row>
    </>
  );
}
