// “The workspace”. One agent can ask several questions in a single terminal.
// A terminal contributes one prompt mark until its last open question is answered.
import { openQuestions, records, unheard } from './page.ts';

export function waitingTerminals() {
  const prompts = new Map<string, ReturnType<typeof openQuestions>[number]>();
  for (const q of openQuestions()) {
    const terminal = records.sessions.get(q.session_id ?? '')?.terminal_id;
    if (terminal && records.terminals.get(terminal)?.state === 'running' && !prompts.has(terminal)) prompts.set(terminal, q);
  }
  return prompts;
}

export const returnedTasks = () => [...records.thoughts.values()]
  .filter(t => t.mode !== 'note' && !t.read && !unheard(t) && (t.status === 'done' || t.status === 'failed'))
  .sort((a,b) => b.updated - a.updated);
