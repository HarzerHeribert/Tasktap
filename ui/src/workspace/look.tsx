// “The project page”: read token declarations as data. Applying a project's
// stylesheet to Tasktap would let the project change the controls reviewing it.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import { CallError } from '../client.ts';
import { assetPath, entries, readAsset } from './picture-data.ts';
import { Picture } from './picture.tsx';

const noTheme = 'This project has no theme file yet.';

function Theme({ project, file, rev, expanded }: { project: string; file: string; rev: number; expanded: boolean }) {
  const [tokens, set] = useState<[string, string][]>([]),
    [error, say] = useState('');
  const stamp = useRef<{ path: string; value: string } | undefined>(undefined);
  useEffect(() => {
    let live = true;
    (async () => {
      const path = assetPath(project, file);
      const { bytes, file: meta } = await readAsset(path, stamp.current?.path === path ? stamp.current.value : undefined);
      if (!bytes || !live) return;
      const css = (await bytes.text()).replace(/\/\*[\s\S]*?\*\//g, '');
      const seen = new Map<string, string>();
      for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) if (!seen.has(m[1]!)) seen.set(m[1]!, m[2]!.trim());
      if (live) {
        stamp.current = { path, value: meta.stamp };
        set([...seen]);
        say('');
      }
    })().catch((e) => {
      if (live) {
        stamp.current = undefined;
        set([]);
        say(e instanceof CallError && e.code === 'gone' ? noTheme : 'Tasktap could not read the theme file.');
      }
    });
    return () => {
      live = false;
    };
  }, [project, file, rev]);
  const isColor = (v: string) => !v.includes('var(') && CSS.supports('color', v);
  const colors = tokens.filter(([, v]) => isColor(v));
  const groups: [string, [string, string][]][] = [
    ['Surfaces', colors.filter(([k]) => /^--(bg|raised|sheet|hover|sel|fill|seam|scrim)/.test(k))],
    ['Text', colors.filter(([k]) => /^--(fg|ink)/.test(k))],
    ['Meaning', colors.filter(([k]) => /^--(asks|fail|accent|add|del)/.test(k))],
  ];
  const used = new Set(groups.flatMap(([, list]) => list.map(([key]) => key)));
  groups.push(['Colours', colors.filter(([key]) => !used.has(key))]);
  const values: [string, [string, string][]][] = [
    ['Type', tokens.filter(([k]) => k.startsWith('--f-'))],
    ['Radii', tokens.filter(([k]) => /^--r(\d|-)/.test(k))],
    ['Measures', tokens.filter(([k]) => /-(w|h)$/.test(k))],
  ];
  const materials = tokens.filter(
    ([k, v]) => ['--key', '--lit'].includes(k) && /^linear-gradient\([#\w.% ,/()-]+\)$/i.test(v) && !/(url|image|var)\(/i.test(v),
  );
  const swatch = ([key, value]: [string, string]) => (
    <span key={key} role="img" aria-label={key + ' '+value} title={key + ' ' + value}>
      <i style={{ backgroundColor: value }} />
    </span>
  );
  return (
    <div class="look-theme">
      {expanded && <><h3>Theme</h3><code>{file}</code></>}
      {error && <span>{error} {expanded ? 'Choose Change on the look to name its theme file.' : 'Open Look to name the theme file.'}</span>}
      {expanded ? (
        <div class="theme-groups">
          {groups
            .filter(([, list]) => list.length)
            .map(([name, list]) => (
              <section key={name}>
                <h4>{name}</h4>
                <div class="token-colors">{list.map(swatch)}</div>
              </section>
            ))}
          {materials.map(([key, value]) => (
            <section key={key}>
              <h4>{key === '--key' ? 'Key' : 'Edge'}</h4>
              <i class="token-material" style={{ backgroundImage: value }} />
            </section>
          ))}
          {values
            .filter(([, list]) => list.length)
            .map(([name, list]) => (
              <section key={name}>
                <h4>{name}</h4>
                {name==='Type' ? <div class="type-specimens">{list.filter(([key])=>['--f-thought','--f-question','--f-text','--f-code'].includes(key)).map(([key,value])=>
                  <span key={key} style={{font:value}} title={value}>{key.slice(4)[0]!.toUpperCase()+key.slice(5)}</span>)}
                  {!list.some(([key])=>key==='--f-thought') && list.map(([key,value])=><span title={value} style={{font:value}}>{key.slice(4)}</span>)}</div>
                  : name==='Radii' ? <div class="radius-specimens">{list.map(([key,value])=>
                    <span key={key} title={key+' '+value} style={{borderRadius:value}}>{value}</span>)}</div> :
                  <div class="measure-specimens">{list.map(([key,value])=><span key={key} title={key}>{key.slice(2)} {value}</span>)}</div>}

              </section>
            ))}
        </div>
      ) : (
        <div class="token-colors">{colors.slice(0, 12).map(swatch)}</div>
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
  const rules = looks.filter((e) => e.body.kind === 'look' && !e.body.tokens && !mood.some((pic) => pic.at === e.key));

  const theme = looks.find(e => e.body.kind === 'look' && e.body.tokens);
  if (!expanded) return (
    <div class="project-look">
      <button type="button" class="plan-look" onClick={open} aria-label="Open Look">
        <strong>{theme?.name ?? 'Look'}</strong>
        {!theme && <span>{noTheme} Open Look to name the theme file.</span>}
        {theme?.body.kind === 'look' && theme.body.tokens &&
          <Theme project={project} file={theme.body.tokens} rev={page.rev} expanded={false} />}
        <span class="look-counts">
          <span>{mood.length} mood {mood.length === 1 ? 'picture' : 'pictures'}</span>
          <span>{rules.length} {rules.length === 1 ? 'rule' : 'rules'}</span>
          <span>{previews.length} {previews.length === 1 ? 'preview' : 'previews'}</span>
        </span>
        <span aria-hidden="true">›</span>
      </button>
    </div>
  );
  return (
    <div class="project-look expanded">
      {!theme && <p>{noTheme} Choose Add look to name the theme file.</p>}
      <div class="look-theme">{looks.map(
        (e) =>
          e.body.kind === 'look' &&
          e.body.tokens && <div key={e.key}><Theme project={project} file={e.body.tokens} rev={page.rev} expanded={expanded} />{row(e)}</div>,
      )}</div>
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
              {name==='Mood' && looks.filter(e=>mood.some(m=>m.at===e.key)).map(row)}
              <div class="look-gallery">
                {pics.map((e) => (
                  <div class={e.proposal ? 'plan-proposal' : ''} key={e.proposal?.id ?? e.at + e.picture.file}>
                    <Picture
                      project={project}
                      at={e.at}
                      picture={e.picture}
                      rev={page.rev}
                      proposal={e.proposal?.id}
                      review={expanded && !!e.proposal}
                    />
                  </div>
                ))}
              </div>
            </section>
          ),
      )}
      {(expanded || rules.length > 0) && (
        <section aria-label="Rules">
          <h3>Rules</h3>
          {expanded ? rules.map(row) : rules.map((e) => <p key={e.key}>{e.text}</p>)}
        </section>
      )}
    </div>
  );
}
