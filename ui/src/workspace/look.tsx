// “The project page”: read token declarations as data. Applying a project's
// stylesheet to Tasktap would let the project change the controls reviewing it.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import { assetPath, entries, readAsset } from './picture-data.ts';
import { Picture } from './picture.tsx';

function Theme({ project, file, rev, expanded }: { project: string; file: string; rev: number; expanded: boolean }) {
  const [tokens, set] = useState<[string, string][]>([]),
    [error, say] = useState('');
  const stamp = useRef<string | undefined>(undefined);
  useEffect(() => {
    let live = true;
    (async () => {
      const { bytes, file: meta } = await readAsset(assetPath(project, file), stamp.current);
      if (!bytes || !live) return;
      const css = (await bytes.text()).replace(/\/\*[\s\S]*?\*\//g, '');
      const seen = new Map<string, string>();
      for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) if (!seen.has(m[1]!)) seen.set(m[1]!, m[2]!.trim());
      if (live) {
        stamp.current = meta.stamp;
        set([...seen]);
        say('');
      }
    })().catch((e) => {
      if (live) {
        set([]);
        say(String(e));
      }
    });
    return () => {
      live = false;
    };
  }, [project, file, rev]);
  const isColor = (v: string) => !v.includes('var(') && CSS.supports('color', v);
  const colors = tokens.filter(([, v]) => isColor(v));
  return (
    <div class="look-theme">
      <h3>Theme</h3>
      <code>{file}</code>
      {error && <p role="alert">{error}</p>}
      <div class="token-colors">
        {(expanded ? colors : colors.slice(0, 12)).map(([k, v]) => (
          <span title={k + ' ' + v}>
            <i style={{ backgroundColor: v }} />
            {expanded && k.slice(2)}
          </span>
        ))}
      </div>
      {expanded && (
        <dl class="token-values">
          {tokens
            .filter(([, v]) => !isColor(v))
            .map(([k, v]) => (
              <div key={k}>
                <dt>{k.slice(2)}</dt>
                <dd>{v}</dd>
              </div>
            ))}
        </dl>
      )}
    </div>
  );
}
export function Look({
  project,
  page,
  looks,
  expanded = false,
  open,
  row,
}: {
  project: string;
  page: PlanPage;
  looks: PlanElement[];
  expanded?: boolean;
  open?: () => void;
  row: (e: PlanElement) => ComponentChildren;
}) {
  const keys = new Set(looks.map((e) => e.key)),
    all = entries(page).filter((e) => keys.has(e.at));
  const mood = all.filter(
    (e) => e.picture.file.includes('/look/mood/') || /mood/i.test(looks.find((l) => l.key === e.at)?.name ?? ''),
  );
  const previews = all.filter((e) => !mood.includes(e));
  return (
    <div class={'project-look' + (expanded ? ' expanded' : '')}>
      {!expanded && (
        <button class="plan-look" onClick={open}>
          <strong>{looks.find((l) => l.body.kind === 'look' && l.body.tokens)?.name ?? 'Project look'}</strong>
          <span>Open Look ›</span>
        </button>
      )}
      {looks.map(
        (e) =>
          e.body.kind === 'look' &&
          e.body.tokens && <Theme key={e.body.tokens} project={project} file={e.body.tokens} rev={page.rev} expanded={expanded} />,
      )}
      {(
        [
          ['Mood', mood],
          ['Previews', previews],
        ] as const
      ).map(
        ([name, pics]) =>
          !!pics.length && (
            <section aria-label={name}>
              <h3>{name}</h3>
              <div class="look-gallery">
                {pics.map((e) => (
                  <div class={e.proposal ? 'plan-proposal' : ''} key={e.proposal?.id ?? e.at + e.picture.file}>
                    <Picture project={project} at={e.at} picture={e.picture} rev={page.rev} review={expanded && !!e.proposal} />
                  </div>
                ))}
              </div>
            </section>
          ),
      )}
      {expanded && (
        <section aria-label="Rules">
          <h3>Rules</h3>
          {looks.map(row)}
        </section>
      )}
    </div>
  );
}
