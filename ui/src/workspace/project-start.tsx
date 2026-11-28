import { Failed } from '../signs/index.tsx';
import { useState } from 'preact/hooks';
import type { FolderStart, PlanPage } from '../../../core/proto/protocol.ts';
import { roleAgent } from './role-agents.ts';
import { uuid7 } from '../client.ts';
import { focusSession } from './model.ts';
import { call, openQuestions, records, redraw, why } from '../page.ts';
import { planFor, write, writePlan } from './plan-reader.ts';

export async function requestParts(page: PlanPage, purpose?: string, sketch?: {path:string; caption:string}) {
  const reader = planFor(page.project_id);
  const {agent,local,available} = roleAgent('draw');
  if (!available) throw Error('The drawing agent needs its local model in Settings.');
  const text = [
    purpose ? 'Draft the parts' : sketch ? 'Draft from sketch' : 'Draft from folder',
    purpose
      ? 'The person gave this purpose: ' + purpose
      : (sketch ? 'Read the sketch and caption.' : 'Read the README and source folders.') +
        ' Write one purpose with tasktap project purpose --says "<sentence>".',
    'Write the three remaining vision lines with tasktap project vision <for-whom|done-when|left-out> --says "<sentence>". Use the person’s purpose and any evidence in the folder. Name the intended user, an observable finish and the scope left out.',
    sketch && sketch.caption,
    sketch && 'Original scratch file: ' + JSON.stringify(sketch.path),
    'Write the functional parts one by one with tasktap project part "<name>" --says "<what it does>". Each line holds at once and shows on the board with your mark.',
    reader.facts?.sources
      ? 'End each part sentence with "Read from " and the actual source folders (or project root) that support it.'
      : '',
    'Write only plan entries. Leave the source files untouched. If something is missing, say so in your terminal and carry on with what is known.',
  ]
    .filter(Boolean)
    .join('\n');
  const id = uuid7();
  reader.draftError = '';
  reader.agentRequest = id;
  localStorage.setItem('tasktap.draft-request.' + page.project_id, id);
  redraw();
  try {
    await call('thought.capture', {
      id,
      project_id: page.project_id,
      work_at: {at:'purpose',word:'drawing'},
      agent,
      ...local,
      source: 'generated',
      strokes: [],
      text,
    });
  } catch (error) {
    reader.agentRequest = '';
    if (localStorage.getItem('tasktap.draft-request.' + page.project_id) === id) localStorage.removeItem('tasktap.draft-request.' + page.project_id);
    throw error;
  }
}

export function FolderEvidence({ facts }: { facts?: FolderStart }) {
  if (!facts || (!facts.readme && !facts.sources)) return null;
  return <div class="folder-evidence">
    <strong>Found in this folder</strong>
    {facts.readme && <span>{facts.readme}</span>}
    {!!facts.sources && <span>{facts.sources} source {facts.sources === 1 ? 'file' : 'files'}</span>}
    {facts.folders.slice(0, 8).map(dir => <code key={dir}>{dir}/</code>)}
  </div>;
}

export function ProjectStart({ page, purpose }: { page: PlanPage; purpose?: string }) {
  const reader = planFor(page.project_id);
  const facts = reader.facts;
  const [value, type] = useState('');
  const [busy, setBusy] = useState(false);
  const code = !!(facts?.sources || facts?.readme);
  const thought = records.thoughts.get(reader.agentRequest);
  const question = thought?.session_id && openQuestions().find(q => q.session_id === thought.session_id && q.reply_via === 'terminal');
  // “Realignment”: the drawing agent's lines hold at once, so the first written part ends the drafting state.
  const hasParts = page.items.some((i) => i.element.body.kind === 'part');
  const working =
    !!reader.agentRequest && !hasParts && (!thought || !['done', 'failed', 'needs_you'].includes(thought.status));
  const declined =
    !hasParts &&
    thought &&
    (thought.status === 'failed'
      ? why(thought)
      : thought.status === 'done'
        ? 'The agent returned without writing parts.'
        : thought.status === 'needs_you'
          ? (question && question.prompt) || 'The agent needs your answer in its terminal.'
          : '');
  const send = async (typed?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      if (typed) {
        await writePlan(page.project_id, write({ key: 'purpose', name: 'Purpose', text: typed, body: { kind: 'purpose' }, pictures: [] }), page.rev);
        type('');
      }
      await requestParts(page, typed ?? purpose);
    } catch (e) {
      reader.draftError = 'The project draft failed. ' + (e instanceof Error ? e.message : String(e));
      redraw();
    } finally {
      setBusy(false);
    }
  };
  const agent = roleAgent('draw').label;
  return (
    <div class="project-start">
      {code && !purpose && (
        <FolderEvidence facts={facts} />
      )}
      {!purpose && thought?.status !== 'needs_you' && (
        <form
          class="purpose-entry"
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim() || code) void send(value.trim() || undefined);
          }}
        >
          <h1>
            <label for={'purpose-' + page.project_id}>What is this project for?</label>
          </h1>
          <textarea
            id={'purpose-' + page.project_id}
            rows={2}
            placeholder="Write the purpose in one sentence"
            value={value}
            onInput={(e) => type(e.currentTarget.value)}
          />
          <div class="plan-actions">
            <button class="key" disabled={busy || working || reader.drafting || (!code && !value.trim())}>
              {value.trim() || !code ? 'Draft vision and parts' : 'Draft with ' + agent}
            </button>
          </div>
        </form>
      )}
      {purpose && !working && !hasParts && thought?.status !== 'needs_you' && (
        <button class="key" disabled={busy} onClick={() => void send()}>
          Draft with {agent}
        </button>
      )}
      {(reader.drafting || working) && (
        <p role="status">{reader.drafting ? 'Reading the folder for a first draft…' : agent + ' is drafting the vision and parts…'}</p>
      )}
      {(reader.draftError || declined) && <Failed>{reader.draftError || declined}</Failed>}
      {!hasParts && thought?.status === 'needs_you' && thought.session_id && (
        <button type="button" class="key" onClick={() => focusSession(thought.session_id!)}>Open terminal</button>
      )}
    </div>
  );
}
