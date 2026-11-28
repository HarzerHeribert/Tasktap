// “Packages, send-off and results”. Read one bounded page only when the
// person opens this package's conversation or asks for the next messages.
import { useRef, useState } from 'preact/hooks';
import type { PackageMessage } from '../../../core/proto/protocol.ts';
import { call } from '../page.ts';
import { Failed, Loading } from '../signs/index.tsx';

export function PackageMessages({project, at, count, legacy}: {
  project:string; at:string; count:number; legacy?:PackageMessage[];
}) {
  const [opened, open] = useState(false);
  const [rows, show] = useState<PackageMessage[]>([]);
  const [next, cursor] = useState<number|null>(null);
  const [busy, wait] = useState(false);
  const lock = useRef(false);
  const [error, fail] = useState('');
  const read = async (after:number|null) => {
    if (lock.current) return;
    lock.current = true; wait(true);
    if (after === null) {show([]);cursor(null);}
    try {
      const page = legacy ? {messages:legacy.filter(m=>m.message.package===at),next:null}
        : await call('package.messages',{project_id:project,package:at,after});
      show(old=>after === null ? page.messages : [...old,...page.messages]);
      cursor(page.next); fail('');
    } catch(e) { fail(e instanceof Error ? e.message : String(e)); }
    finally {lock.current=false;wait(false);}
  };
  if (!count) return null;
  return <section aria-label="Package messages">
    <button class="btn" aria-expanded={opened} onClick={()=>{
      open(!opened);
      if (!opened && !busy) void read(null);
    }}>{count} {count===1?'message':'messages'}{opened && busy && !error && next === null && <Loading local label="Reading package messages"/>}</button>
    {opened && <>{rows.map((m,i)=><div class="plan-row" key={i}>
      <strong>{{claim:'Claim',heads_up:'Heads-up',handoff:'Handoff'}[m.message.kind]}</strong>{' '}
      <span>{m.agent}</span><p>{m.message.text}</p>
    </div>)}
    {error ? <Failed>{error} <button class="btn" disabled={busy} onClick={()=>void read(next)}>Read messages again{busy && <Loading local label="Reading package messages"/>}</button></Failed>
      : next !== null && <button class="btn" disabled={busy} onClick={()=>void read(next)}>More messages{busy && <Loading local label="Reading package messages"/>}</button>}
    </>}
  </section>;
}
