import { Failed } from '../signs/index.tsx';
import { useState } from 'preact/hooks';
import type { FolderStart, PlanPage } from '../../../core/proto/protocol.ts';
import { cap } from '../capture.tsx';
import { uuid7 } from '../client.ts';
import { focusSession } from './model.ts';
import { agentName, call, openQuestions, records, redraw, why } from '../page.ts';
import { chosen } from '../rings.tsx';
import { changePlan, planFor, write } from './plan-reader.ts';

export async function requestParts(page: PlanPage, purpose?: string, sketch?: string) {
  const reader = planFor(page.project_id);
  const agent = chosen().a?.id;
  if (!agent) throw Error('Choose an agent in the Composer to draft the parts.');
  const text = [
    purpose ? 'Draft the parts' : sketch ? 'Draft from sketch' : 'Draft from folder',
    purpose
      ? 'The person gave this purpose: ' + purpose
      : (sketch ? 'Read the sketch and caption.' : 'Read the README and source folders.') +
        ' Propose one purpose with tasktap project propose purpose --says "<sentence>".',
    'Draft the three remaining vision lines with tasktap project propose vision <for-whom|done-when|left-out> --says "<sentence>". Use the person’s purpose and any evidence in the folder. Name the intended user, an observable finish and the scope left out.',
    sketch,
    'Propose the functional parts one by one with tasktap project propose part "<name>" --says "<what it does>".',
    reader.facts?.sources
      ? 'End each part sentence with "Read from " and the actual source folders (or project root) that support it.'
      : '',
    'Only propose plan entries. Leave the source files untouched.',
  ]
    .filter(Boolean)
    .join('\n');
  const id = uuid7();
  reader.draftError = '';
  reader.agentRequest = id;
  localStorage.setItem('tasktap.draft-request.' + page.project_id, id);
  reader.draftTerminalPending = true;
  redraw();
  try {
    await call('thought.capture', {
      id,
      project_id: page.project_id,
      agent,
      ...cap.local,
      weight: cap.weight,
      source: 'generated',
      strokes: [],
      text,
    });
  } catch (error) {
    reader.agentRequest = '';
    if (localStorage.getItem('tasktap.draft-request.' + page.project_id) === id) localStorage.removeItem('tasktap.draft-request.' + page.project_id);
    reader.draftTerminalPending = false;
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
  const proposed = page.proposals.some((p) => p.edit.kind === 'write' && p.edit.element.body.kind === 'part');
  const working =
    !!reader.agentRequest && !proposed && (!thought || !['done', 'failed', 'needs_you'].includes(thought.status));
  const declined =
    !proposed &&
    thought &&
    (thought.status === 'failed'
      ? why(thought)
      : thought.status === 'done'
        ? 'The agent returned without proposing parts.'
        : thought.status === 'needs_you'
          ? (question && question.prompt) || 'The agent needs your answer in its terminal.'
          : '');
  const send = async (typed?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      if (typed) {
        await changePlan('plan.change', {
          project_id: page.project_id,
          if_rev: page.rev,
          edit: write({ key: 'purpose', name: 'Purpose', text: typed, body: { kind: 'purpose' }, pictures: [] }),
        });
        type('');
      }
      await requestParts(page, typed ?? purpose);
    } catch (e) {
      reader.draftError = 'Could not draft the parts. ' + (e instanceof Error ? e.message : String(e));
      redraw();
    } finally {
      setBusy(false);
    }
  };
  const agent = agentName(chosen().a?.id);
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
              {value.trim() || !code ? 'Set purpose and draft parts' : 'Draft with ' + agent}
            </button>
          </div>
        </form>
      )}
      {purpose && !working && !proposed && thought?.status !== 'needs_you' && (
        <button class="key" disabled={busy} onClick={() => void send()}>
          Draft parts with {agent}
        </button>
      )}
      {(reader.drafting || working) && (
        <p role="status">{reader.drafting ? 'Reading the folder for a first draft…' : agent + ' is drafting parts…'}</p>
      )}
      {(reader.draftError || declined) && <Failed>{reader.draftError || declined}</Failed>}
      {!proposed && thought?.status === 'needs_you' && thought.session_id && (
        <button type="button" class="key" onClick={() => focusSession(thought.session_id!)}>Open terminal</button>
      )}
    </div>
  );
}
