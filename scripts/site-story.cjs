// “Frames”, change 15, as realigned by “Terminals first”. The notch counts only a terminal that waits at its agent's
// own prompt, and a returned result opens separately. Neither asks the person to take, answer or agree.
// Only fixture records reach the public site.
const { scene } = require('./instrument-fixtures.cjs');
const E = (codes, text) => `\x1b[${codes}m${text}\x1b[0m`;

function story(step) {
  const records = scene('workspace', { now: Date.UTC(2026, 10, 28, 9, 41) });
  const { timer, projects } = records.ids;
  const thought = records.thoughts.find(t => t.id === timer.thought);
  const session = records.sessions.find(s => s.id === timer.session);
  const terminal = records.terminals.find(t => t.id === timer.terminal);
  const task = 'Fit the timer digits on phones.';
  Object.assign(thought, {text:task, brief:task});
  terminal.title = 'Rehearsal timer';
  // The agent's own prompt, answered in its terminal: the surface only says that the terminal waits.
  const question = {...records.questions[0], thought_id:thought.id, session_id:session.id, reply_via:'terminal',
    prompt:'Move the lap list below the timer on phones?', kind:'choice', choices:['Move the list below', 'Keep the list beside the timer']};
  const work = 'Claude Code\r\n\r\n> '+task+'\r\n\r\n  Read src/rehearsal/Timer.tsx\r\n  Checking the layout at 390 px';
  // The window shows five lines of the terminal; the agent's prompt fills the last three of them.
  const prompt = '> '+task+'\r\n  Checking the layout at 390 px\r\n'+E('1', question.prompt)+'\r\n'+E('36', '❯ 1. ')+question.choices[0]+'\r\n  2. '+question.choices[1];
  const result = {...records.results[0], thought_id:thought.id, session_id:session.id,
    summary:'The timer digits stay on one line. The lap list sits below the timer on phones.'};
  if (step === 'result') {
    Object.assign(thought, {status:'done', phase:'done', live:false, workdir:{
      ...records.thoughts.find(t => t.workdir?.changes === 'pending').workdir,
      path:'/Users/example/projects/cuegrid-timer', branch:'tasktap/timer', changes:'kept', files:3, insertions:21, deletions:6}});
    session.state = 'idle';
  }
  const active = ['place','work','ask','result'].includes(step);
  return {...records, thoughts:active ? [thought] : [], sessions:active ? [session] : [],
    terminals:active ? [terminal] : [], projects:records.projects.filter(p => p.id === projects.cuegrid),
    questions:step === 'ask' ? [question] : [], results:step === 'result' ? [result] : [],
    layouts:[], dictations:[], screens:{[terminal.id]: step === 'place' ? 'Claude Code\r\n\r\n> '+task : step === 'ask' ? prompt : work},
    glance:{...records.glance, working:active && step !== 'result' ? 1 : 0, needs_you:0,
      done:step === 'result' ? 1 : 0, failed:0, question:step === 'ask' ? question.id : null}};
}

module.exports = {story};
