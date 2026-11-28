// “Frames”, change 3. Search the scrollback of the terminal under the field.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { token } from '../motion/timing.ts';
import { engines } from './terminal.ts';
import { focusTerminal, label, redraw, ui } from './model.ts';

export function TerminalFind({ id }: { id: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [count, report] = useState('');
  const engine = engines.get(id);
  useLayoutEffect(() => {
    input.current?.focus();
    const event = engine?.search.onDidChangeResults(({ resultIndex, resultCount }) =>
      report(resultIndex >= 0 ? (resultIndex + 1) + ' of ' + resultCount : resultCount ? resultCount + ' matches' : 'No matches'));
    return () => {
      event?.dispose();
      engine?.search.clearDecorations();
    };
  }, [engine]);
  function search(back = false, incremental = false) {
    const query = input.current?.value;
    if (!query) { engine?.search.clearDecorations(); engine?.term.clearSelection(); report(''); return; }
    const decorations = { matchBackground: token('--line2'), matchOverviewRuler: token('--fg3'),
      activeMatchBackground: token('--fg2'), activeMatchColorOverviewRuler: token('--fg') };
    const found = back ? engine?.search.findPrevious(query, { decorations }) : engine?.search.findNext(query, { incremental, decorations });
    if (!found) report('No matches');
  }
  function close() { ui.find = ''; redraw(); engine?.term.focus(); focusTerminal(id); }
  return <div class="terminal-find" role="search" aria-label={'Find in ' + label(id)} onKeyDown={e => {
    if (e.isComposing) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Enter' && e.target === input.current) { e.preventDefault(); search(e.shiftKey); }
  }}>
    <input ref={input} id="find-text" type="text" aria-label="Find in terminal" placeholder="Find in terminal" autoComplete="off" spellcheck={false} onInput={() => search(false,true)} />
    <span role="status">{count}</span>
    <button type="button" class="ib" title="Previous match (Shift+Enter)" aria-label="Previous match" onClick={() => search(true)}>‹</button>
    <button type="button" class="ib" title="Next match (Enter)" aria-label="Next match" onClick={() => search()}>›</button>
    <button type="button" class="ib" title="Close Find (Esc)" aria-label="Close Find" onClick={close}>×</button>
  </div>;
}
