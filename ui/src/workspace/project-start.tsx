import { useState } from 'preact/hooks';
import type { PlanPage } from '../../../core/proto/protocol.ts';
import { cap } from '../capture.tsx';
import { uuid7 } from '../client.ts';
import { agentName, call, records, redraw, why } from '../page.ts';
import { chosen } from '../rings.tsx';
import { I } from '../ui.tsx';
import { openPad } from './model.ts';
import { planFor, write } from './plan-reader.ts';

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
  reader.draftTerminalPending = true;
  redraw();
  try {
    await call('thought.capture', {
      id,
      project_id: page.project_id,
      agent,
      ...cap.local,
      weight: cap.weight,
      source: 'typed',
      strokes: [],
      text,
    });
  } catch (error) {
    reader.agentRequest = '';
    reader.draftTerminalPending = false;
    throw error;
  }
}

export function ProjectStart({ page, purpose }: { page: PlanPage; purpose?: string }) {
  const reader = planFor(page.project_id);
  const facts = reader.facts;
  const [value, type] = useState('');
  const [manual, setManual] = useState(false);
  const [busy, setBusy] = useState(false);
  const code = !!(facts?.sources || facts?.readme);
  const thought = records.thoughts.get(reader.agentRequest);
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
          ? 'The agent needs your answer in its terminal.'
          : '');
  const send = async (typed?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      if (typed) {
        await call('plan.change', {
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
  const pendingPurpose = page.proposals.some((p) => p.edit.kind === 'write' && p.edit.element.body.kind === 'purpose');
  return (
    <div class="project-start">
      {code && !purpose && (
        <div class="folder-evidence">
          <strong>Found in this folder</strong>
          <span>{facts?.readme}</span>
          <span>
            {facts!.sources} source {facts!.sources === 1 ? 'file' : 'files'}
          </span>
          {facts!.folders.slice(0, 8).map((dir) => (
            <code key={dir}>{dir}/</code>
          ))}
        </div>
      )}
      {!purpose && pendingPurpose && !manual && (
        <button class="btn" onClick={() => setManual(true)}>
          Write your own purpose
        </button>
      )}
      {!purpose && (!pendingPurpose || manual) && (
        <form
          class="purpose-entry"
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim()) void send(value.trim());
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
            {value.trim() && (
              <button class="key" disabled={busy}>
                Set purpose and draft parts
              </button>
            )}
            {code && !value.trim() && !pendingPurpose && !reader.drafting && !working && (
              <button type="button" class="key" onClick={() => void send()}>
                Draft with {agent}
              </button>
            )}
            <button type="button" class="btn" onClick={() => openPad(page.project_id, { ...cap, draft: value })}>
              <I n="pad" /> Draw
            </button>
          </div>
        </form>
      )}
      {purpose && !working && !proposed && (
        <button class="key" disabled={busy} onClick={() => void send()}>
          Draft parts with {agent}
        </button>
      )}
      {(reader.drafting || working) && (
        <p role="status">{reader.drafting ? 'Reading the folder for a first draft…' : agent + ' is drafting parts…'}</p>
      )}
      {(reader.draftError || declined) && <p role="alert">{reader.draftError || declined}</p>}
    </div>
  );
}
