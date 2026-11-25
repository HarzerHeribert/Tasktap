// “Routing”: offer an existing run only when its registered part or code is named.
import { useEffect, useState } from 'preact/hooks';
import type { RegistryEntry } from '../../core/proto/protocol.ts';
import { readRegistry } from './workspace/registry-data.ts';
import { records, serves } from './page.ts';

export function useSessionHint(project: string, draft: string) {
  const [mapping, setMapping] = useState<{ project: string; entries: RegistryEntry[] }>();
  const running = [...records.sessions.values()].filter(s => s.project_id === project && s.state === 'working');
  const active = running.map(s => s.id).sort().join(',');
  const composing = !!draft.trim();
  useEffect(() => {
    let current = true;
    if (active && composing && serves('registry.read')) {
      void readRegistry(project, () => current).then(entries => {
        if (entries && current) setMapping({project, entries});
      }).catch(() => { if (current) setMapping(undefined); });
    }
    return () => { current = false; };
  }, [project, active, composing]);

  const words = (s: string) => ' ' + s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
  if (!draft.trim() || mapping?.project !== project) return undefined;
  const text = words(draft);
  for (const {ownership, code} of mapping.entries) {
    if (ownership.kind !== 'with_part' || !ownership.last_session) continue;
    const terms = [ownership.at.split('/').at(-1), code.path, code.kind === 'symbol' && code.name];
    if (!terms.some(t => t && text.includes(words(t)))) continue;
    const session = running.find(s => s.id === ownership.last_session);
    if (session) return session;
  }
}
