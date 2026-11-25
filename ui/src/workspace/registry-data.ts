import type { RegistryEntry, RegistryPage } from '../../../core/proto/protocol.ts';
import { call } from '../page.ts';

export async function readRegistry(project: string, current: () => boolean) {
  const entries: RegistryEntry[] = [];
  let cursor: string | null = null;
  do {
    const page: RegistryPage = await call('registry.read', {project_id: project, cursor});
    if (!current()) return;
    entries.push(...page.entries);
    cursor = page.next;
  } while (cursor);
  return entries;
}
