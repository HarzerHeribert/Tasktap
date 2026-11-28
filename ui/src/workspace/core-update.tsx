// Core design §3. A pending core update names the live work before offering restart.
import { useEffect, useState } from 'preact/hooks';
import { VERSION, type CoreStatus } from '../../../core/proto/protocol.ts';
import { call, records } from '../page.ts';
import { Failed } from '../signs/index.tsx';
import { plural } from '../ui.tsx';

export function CoreUpdate({ waiting = false }: { waiting?: boolean }) {
  const [status, setStatus] = useState<CoreStatus | null>(null);
  const [readError, reportRead] = useState('');
  const [actionError, reportAction] = useState('');
  const [accepted, acceptedRetirement] = useState<'' | 'now' | 'idle'>('');
  const [busy, setBusy] = useState(false);
  const [attempt, retry] = useState(0);
  const live = [...records.terminals.values()].filter(t => t.state === 'running').length;
  useEffect(() => {
    let alive = true;
    let timer: number;
    let reading = false;
    const read = async () => {
      if (reading || document.hidden) return;
      reading = true;
      try {
        const current = await call('core.status', {});
        if (alive) { setStatus(current); reportRead(''); }
      } catch (e) {
        if (alive) reportRead(e instanceof Error ? e.message : String(e));
      } finally {
        reading = false;
        if (alive && waiting && !document.hidden) timer = window.setTimeout(read, 5000);
      }
    };
    const visible = () => { clearTimeout(timer); void read(); };
    visible();
    document.addEventListener('visibilitychange', visible);
    return () => { alive = false; clearTimeout(timer); document.removeEventListener('visibilitychange', visible); };
  }, [waiting, live, attempt]);
  async function retire(when: 'idle' | 'now') {
    if (busy) return;
    setBusy(true);
    reportAction('');
    try {
      const current = await call('core.status', {});
      setStatus(current);
      if (current.v[0] > VERSION) return;
      if (when === 'now' && (current.terminals !== status?.terminals || current.terminal_set !== status?.terminal_set)) return;
      await call('core.retire', { when, ...(when === 'now' && status?.terminal_set ? {expected_terminal_set:status.terminal_set} : {}) });
      acceptedRetirement(when);
    } catch (e) {
      reportAction(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }
  const newer = !!status && status.v[0] > VERSION;
  return <section class="core-update" aria-label="Core update">
    <h1>Core update</h1>
    <div class="update-state">
      <span aria-hidden={accepted ? true : undefined}>{newer ? 'The running core needs a newer version of Tasktap' : 'Tasktap finishes updating when running work ends'}</span>
      {accepted && <span role="status">{accepted === 'idle' ? 'Waiting for sessions to end' : 'Restarting the core…'}</span>}
    </div>
    {status && <span>Running core {status.build}, {plural(status.terminals, 'live session', 'live sessions')}</span>}
    {status && !newer && <div class="update-actions">
      {waiting && <button class="btn" disabled={busy || !!accepted} onClick={() => void retire('idle')}>Wait for sessions to end</button>}
      <button class="btn danger" disabled={busy || accepted === 'now'} onClick={() => void retire('now')}>Restart now (ends {plural(status.terminals, 'session', 'sessions')})</button>
    </div>}
    {readError && <Failed>Tasktap could not read the running core. {readError} <button class="btn" onClick={() => retry(n => n + 1)}>Read core status again</button></Failed>}
    {actionError && <Failed>Tasktap could not change when the core restarts. {actionError}</Failed>}
  </section>;
}
