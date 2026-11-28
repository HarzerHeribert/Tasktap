// “Frames”, change 15. The waiting count and its workspace destination use
// the same task and question IDs. Only fixture records reach the public site.
const { scene } = require('./instrument-fixtures.cjs');

function story(step) {
  const records = scene('workspace', { now: Date.UTC(2026, 10, 28, 9, 41) });
  const { timer, projects } = records.ids;
  const thought = records.thoughts.find(t => t.id === timer.thought);
  const session = records.sessions.find(s => s.id === timer.session);
  const terminal = records.terminals.find(t => t.id === timer.terminal);
  const task = 'Keep the timer digits on one line on phones.';
  Object.assign(thought, {text:task, brief:task});
  terminal.title = 'Rehearsal timer';
  const question = {...records.questions[0], thought_id:thought.id, session_id:session.id,
    prompt:'Move the lap list below the timer on phones?', choices:['Move the list below', 'Keep the list beside the timer']};
  const result = {...records.results[0], thought_id:thought.id, session_id:session.id,
    summary:'The timer digits stay on one line. The lap list sits below the timer on phones.'};
  if (step === 'ask') thought.status = 'needs_you';
  if (step === 'result') {
    Object.assign(thought, {status:'done', phase:'done', live:false, workdir:{
      ...records.thoughts.find(t => t.workdir?.changes === 'pending').workdir,
      path:'/Users/example/projects/cuegrid-timer', branch:'tasktap/timer', files:3, insertions:21, deletions:6}});
    session.state = 'idle';
  }
  const active = ['place','work','ask','result'].includes(step);
  return {...records, thoughts:active ? [thought] : [], sessions:active ? [session] : [],
    terminals:active ? [terminal] : [], projects:records.projects.filter(p => p.id === projects.cuegrid),
    questions:step === 'ask' ? [question] : [], results:step === 'result' ? [result] : [],
    layouts:[], dictations:[], screens:{[terminal.id]: step === 'place' ? 'Claude Code\r\n\r\n> '+task :
      'Claude Code\r\n\r\n> '+task+'\r\n\r\n  Read src/rehearsal/Timer.tsx\r\n  Checking the layout at 390 px'},
    glance:{...records.glance, working:active && step !== 'result' ? 1 : 0, needs_you:step === 'ask' ? 1 : 0,
      done:step === 'result' ? 1 : 0, failed:0, question:step === 'ask' ? question.id : null}};
}

module.exports = {story};
