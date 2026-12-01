// “Board order”, Outline: a project of four parts for the List's outline. The rehearsal timer holds entries of every
// kind and three open points, the cue sheet one open point, the stage clock entries without a point, the export
// nothing. Some writes are new since the person's last visit, so their writers' marks stand lit.
const point = (n) => '0193a4b2-7c00-7000-8000-00000000000' + n;
const codex = { kind: 'agent', agent: 'codex' }, claude = { kind: 'agent', agent: 'claude' }, you = { kind: 'person' };
const entry = (key, name, text, body, author, pictures = []) => ({ agreement: 'unagreed', element: { key, name, text, body, pictures, author } });
const pkg = { state: 'ready', not_handling: [], cleared_first: [], pieces_to_reuse: [], depends_on: [] };
const card = (key, x, y) => ({ key, x, y, part: null, pin: null });
const pin = (key, x, y, part, author, says, body) =>
  ({ key, x, y, part, pin: { agent: author.kind === 'agent' ? author.agent : null, author, says, body } });

/** Replace a craft scene's plan in place; its calls read the plan when they answer. */
function outlinePlan(plan) {
  plan.items = [
    entry('purpose', 'Purpose', 'Rehearse a play with every cue on time.', { kind: 'purpose' }, you),
    entry('part/timer', 'Rehearsal timer', 'Keep the remaining scene time visible.', { kind: 'part' }, codex),
    entry('flow/timer/start', 'Start the scene', 'The stage manager starts the scene clock.', { kind: 'step', part: 'part/timer' }, codex),
    entry('flow/timer/count', 'Count down', 'Count down from the time on the cue card.', { kind: 'step', part: 'part/timer' }, claude),
    entry('flow/timer/warn', 'Warn at one minute', 'Show the last minute in the warning tone.', { kind: 'step', part: 'part/timer' }, codex),
    entry('flow/timer/end', 'Ring the bell', 'Ring once when the scene time ends.', { kind: 'step', part: 'part/timer' }, you),
    entry('state/timer/paused', 'Paused', 'The digits hold and dim while the timer is paused.', { kind: 'state', part: 'part/timer' }, claude),
    entry('state/timer/over', 'Over time', 'After zero the time counts up in the warning tone.', { kind: 'state', part: 'part/timer' }, codex),
    entry('look/timer', 'Timer face', 'The digits keep their width.', { kind: 'look', at: 'part/timer', tokens: null }, codex),
    entry('decided/timer/pause', 'Keep pause', 'Pause keeps the remaining time when the window closes.', { kind: 'decision', at: 'part/timer' }, you),
    entry('decided/timer/bell', 'Same bell', 'Every scene ends with the same bell.', { kind: 'decision', at: 'part/timer' }, claude),
    entry('decided/timer/source', 'Stage time', 'The stage clock supplies the time; the timer never keeps its own.', { kind: 'decision', at: 'part/timer' }, codex),
    entry('package/timer', 'Build the rehearsal timer', 'Read the remaining time from the stage clock.', { kind: 'package', part: 'part/timer', package: pkg }, codex),
    entry('open/timer/stop', 'Stopped early', 'How does a scene stopped early appear?', { kind: 'question', at: 'part/timer' }, claude),
    entry('open/timer/skip', 'Skipped cue', 'Does a skipped cue restart the clock?', { kind: 'question', at: 'flow/timer/count' }, codex),
    entry('part/cues', 'Cue sheet', 'Keep the cues in performance order.', { kind: 'part' }, claude),
    entry('flow/cues/next', 'Next cue', 'Advance to the next cue on the sheet.', { kind: 'step', part: 'part/cues' }, claude),
    entry('decided/cues/order', 'Performance order', 'Cues stay in performance order, never in number order.', { kind: 'decision', at: 'part/cues' }, you),
    entry('part/clock', 'Stage clock', 'Show the time of day to the stage crew.', { kind: 'part' }, codex),
    entry('flow/clock/sync', 'Sync', 'Read the time from the theatre network.', { kind: 'step', part: 'part/clock' }, codex),
    entry('decided/clock/hours', 'Hours', 'The clock shows 24 hours.', { kind: 'decision', at: 'part/clock' }, claude),
    entry('part/export', 'Export', 'Hand the cue timings to the lighting desk.', { kind: 'part' }, you),
  ];
  plan.board = [
    card('purpose', 0, 0),
    card('part/timer', 0, 240), card('part/cues', 320, 240), card('part/clock', 640, 240), card('part/export', 960, 240),
    pin('pin/0193a4b2-7c00-7000-8000-000000000101', 0, 520, 'part/timer', codex, 'The bell is too quiet in the hall.',
      { kind: 'note', words: 'Measured from row 20, the bell reached 52 dB under the orchestra. The gain is set in src/sound/bell.rs:130 and nothing raises it for the hall.' }),
    pin('pin/0193a4b2-7c00-7000-8000-000000000102', 290, 520, 'part/timer', you, '',
      { kind: 'note', words: 'Ask the stage manager which tone warns the cast.' }),
    pin('pin/0193a4b2-7c00-7000-8000-000000000103', 0, 760, 'part/timer', claude, 'Timer face at full size',
      { kind: 'picture', file: 'timer.svg' }),
    pin('pin/0193a4b2-7c00-7000-8000-000000000104', 320, 520, 'part/cues', claude, 'The lighting desk reads cue numbers from this sheet.',
      { kind: 'note', words: 'https://example.com/lighting-desk/manual/cue-import-format-version-4' }),
  ];
  const open = { state: 'open' };
  plan.challenges = [
    { id: point(1), run: point(9), part: 'part/timer', at: 'flow/timer/count', kind: 'gap', agent: 'codex', resolution: open,
      words: 'Nothing says what the timer shows when the stage clock is lost.',
      detail: 'Count down reads the stage clock, but no state covers a lost connection. src/stage/clock.rs:88 returns None after five seconds and the face keeps the last digits.' },
    { id: point(2), run: point(9), part: 'part/timer', at: 'decided/timer/pause', kind: 'contradiction', agent: 'claude', resolution: open,
      words: 'Pause keeps the time while the stage clock runs on.',
      detail: 'Keep pause holds the remaining time; Stage time says the timer never keeps its own.' },
    { id: point(3), run: point(9), part: 'part/timer', at: 'decided/timer/bell', kind: 'assumption', agent: 'codex', resolution: open,
      words: 'The bell is assumed to carry over the orchestra.' },
    { id: point(4), run: point(9), part: 'part/timer', at: 'part/timer', kind: 'gap', agent: 'codex',
      resolution: { state: 'answered', words: 'The scene clock starts with the first cue.' }, resolved_by: codex,
      words: 'Nothing says when the scene clock starts.' },
    { id: point(5), run: point(9), part: 'part/cues', at: 'part/cues', kind: 'unclear', agent: 'claude', resolution: open,
      words: 'Which cue ends the rehearsal?' },
  ];
  plan.unseen = [
    { at: 'decided/timer/source', record: 'record-outline-1' },
    { at: 'pin/0193a4b2-7c00-7000-8000-000000000101', record: 'record-outline-2' },
    { at: 'challenge/' + point(1), record: 'record-outline-3', added: true },
    { at: 'flow/clock/sync', record: 'record-outline-4' },
  ];
  plan.activity = undefined;
  return plan;
}

module.exports = { outlinePlan, outlinePoint: point };
