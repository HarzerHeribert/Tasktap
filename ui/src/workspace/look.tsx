import { Failed } from '../signs/index.tsx';
// “The project page”: read token declarations as data. Applying a project's
// stylesheet to Tasktap would let the project change the controls reviewing it.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import { assetPath, entries, readAsset } from './picture-data.ts';
import { Picture } from './picture.tsx';

const radiusToken = (key: string) => /^--r(\d|-)/.test(key);
type Token = [string, string];

// Board 09 orders radii by their displayed size. Let CSS resolve rem, percent
// and calc() in the same box as the specimen, once when the token file changes.
function orderRadiusSamples(tokens: Token[]) {
  const radii = tokens.filter(([key]) => radiusToken(key));
  if (radii.length < 2) return tokens;
  const ruler = document.createElement('div');
  ruler.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;width:26px;height:26px;contain:strict;font:var(--f-num)';
  const length = ruler.appendChild(document.createElement('div'));
  document.body.append(ruler);
  try {
    const measured = radii.map(token => {
      ruler.style.borderTopLeftRadius = '0px';
      ruler.style.borderTopLeftRadius = token[1];
      const radius = getComputedStyle(ruler).borderTopLeftRadius;
      length.style.width = CSS.supports('width', radius) ? radius : radius.split(' ')[0]!;
      return {token, pixels: length.getBoundingClientRect().width};
    });
    return [...tokens.filter(([key]) => !radiusToken(key)), ...measured.sort((a,b) => a.pixels - b.pixels).map(m => m.token)];
  } finally {
    ruler.remove();
  }
}

const measures: Record<string, string> = {
  '--side-w': 'Sidebar', '--bar-h': 'Bar', '--tab-h': 'Tab', '--row-h': 'Row', '--rail-h': 'Rail',
};

function Theme({ project, file, rev, expanded, strip }: { project: string; file: string; rev: number; expanded: boolean; strip?: (swatches: ComponentChildren) => ComponentChildren }) {
  const [tokens, set] = useState<[string, string][]>([]),
    [error, say] = useState('');
  const [attempt, retry] = useState(0);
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
        set(orderRadiusSamples([...seen]));
        say('');
      }
    })().catch(() => {
      if (live) {
        stamp.current = undefined;
        set([]);
        say('Tasktap could not read the theme file ' + file + '.');
      }
    });
    return () => {
      live = false;
    };
  }, [project, file, rev, attempt]);
  const isColor = (v: string) => !v.includes('var(') && CSS.supports('color', v);
  const colors = tokens.filter(([, v]) => isColor(v));
  const groups: [string, [string, string][]][] = [
    ['Surfaces', colors.filter(([k]) => /^--(bg|raised|sheet|hover|sel|fill|seam|scrim)/.test(k))],
    ['Text', colors.filter(([k]) => /^--(fg|ink)/.test(k))],
    ['Meaning', colors.filter(([k]) => /^--(asks|fail|accent|add|del)/.test(k))],
  ];
  const used = new Set(groups.flatMap(([, list]) => list.map(([key]) => key)));
  groups.push(['Colours', colors.filter(([key]) => !used.has(key))]);
  const type = tokens.filter(([key]) => key.startsWith('--f-'));
  const typeSamples = type.filter(([key]) => ['--f-thought','--f-question','--f-text','--f-section'].includes(key));
  const geometry = tokens.filter(([key]) => key in measures);
  const values: [string, Token[]][] = [
    ['Type', typeSamples.length ? typeSamples : type],
    ['Radii', tokens.filter(([key]) => radiusToken(key))],
    ['Measures', geometry.length ? geometry : tokens.filter(([key]) => /-(w|h)$/.test(key))],
  ];
  const materials = tokens.filter(
    ([k, v]) => ['--key', '--lit'].includes(k) && /^linear-gradient\([#\w.% ,/()-]+\)$/i.test(v) && !/(url|image|var)\(/i.test(v),
  );
  const swatch = ([key, value]: [string, string]) => (
    <span key={key} role="img" aria-label={key + ' '+value} title={key + ' ' + value}>
      <i style={{ backgroundColor: value }} />
    </span>
  );
  const failure = error && <Failed as="div">{error} <button type="button" class="btn" onClick={() => retry(n => n+1)}>Read theme again</button></Failed>;
  if (strip) return <>{strip(<div class="look-theme"><div class="token-colors">{colors.slice(0, 12).map(swatch)}</div></div>)}{failure}</>;
  return (
    <div class="look-theme">
      {expanded && <header class="theme-heading"><h3>Theme</h3><code>{file}</code></header>}
      {failure}
      {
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
              <span class={'token-material ' + (key === '--key' ? 'key-sample' : 'edge-sample')} style={{ backgroundImage: value }}>
                {key === '--key' && 'Start'}
              </span>
            </section>
          ))}
          {values
            .filter(([, list]) => list.length)
            .map(([name, list]) => (
              <section key={name}>
                <h4>{name}</h4>
                {name === 'Type' ? <div class="type-specimens">{list.map(([key,value]) =>
                  <span key={key} style={{font:value}} title={value}>{key.slice(4,5).toUpperCase() + key.slice(5)}</span>
                )}</div> : name === 'Radii' ? <div class="radius-specimens">{list.map(([key,value]) =>
                  <span key={key} title={key + ' ' + value} style={{borderRadius:value}}>{value.includes('(') ? key.slice(4) : value}</span>
                )}</div> : <div class="measure-specimens">{list.map(([key,value]) =>
                  <span key={key} title={key}>{measures[key] ?? key.slice(2)} {value}</span>
                )}</div>}

              </section>
            ))}
        </div>
      }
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
  row: (e: PlanElement, pictures?: PlanElement['pictures'], section?: string) => ComponentChildren;
}) {
  const keys = new Set(looks.map((e) => e.key)),
    all = entries(page).filter((e) => keys.has(e.at));
  const mood = all.filter(
    (e) => e.picture.file.includes('/look/mood/') || /mood/i.test(looks.find((l) => l.key === e.at)?.name ?? ''),
  );
  const previews = all.filter((e) => !mood.includes(e));
  const rules = looks.filter((e) => e.body.kind === 'look' && !e.body.tokens && !mood.some((pic) => pic.at === e.key));

  const theme = looks.find(e => e.body.kind === 'look' && e.body.tokens);
  if (!expanded) {
    const strip = (swatches: ComponentChildren) => (
      <button type="button" class="plan-look" onClick={open} aria-label="Open Look">
        <strong>{theme?.name ?? 'Look'}</strong>

        {swatches}
        <span class="look-counts">
          {mood.length > 0 && <span>{mood.length} mood {mood.length === 1 ? 'picture' : 'pictures'}</span>}
          {rules.length > 0 && <span>{rules.length} {rules.length === 1 ? 'rule' : 'rules'}</span>}
          {previews.length > 0 && <span>{previews.length} {previews.length === 1 ? 'preview' : 'previews'}</span>}
        </span>
        <span aria-hidden="true">›</span>
      </button>
    );
    return <div class="project-look">{theme?.body.kind === 'look' && theme.body.tokens
      ? <Theme project={project} file={theme.body.tokens} rev={page.rev} expanded={false} strip={strip}/>
      : strip(null)}</div>;
  }
  function gallery(name: 'Mood' | 'Previews', pics: typeof all) {
    return <section aria-label={name}>
      <h3>{name}</h3>
      {name === 'Mood' && looks.filter(e => mood.some(m => m.at === e.key)).map(e => row(e, [], name))}
      <div class="look-gallery">
        {pics.map(e => <div key={e.proposal?.id ?? e.at + e.picture.file} class={e.proposal ? 'plan-proposal' : ''}>
          <Picture project={project} at={e.at} picture={e.picture} rev={page.rev}
            proposal={e.proposal?.id} review={!!e.proposal}/>
        </div>)}
      </div>
    </section>;
  }
  return (
    <div class="project-look expanded">

      {theme && <div class="look-theme-column">{looks.map(
        (e) =>
          e.body.kind === 'look' &&
          e.body.tokens && <div key={e.key}><Theme project={project} file={e.body.tokens} rev={page.rev} expanded={expanded} />{row(e, [], 'Theme')}</div>,
      )}</div>}
      {mood.length > 0 && gallery('Mood', mood)}
      {rules.length > 0 && (
        <section aria-label="Rules">
          <h3>Rules</h3>
          {rules.map(e => row(e, [], 'Rules'))}
        </section>
      )}
      {previews.length > 0 && gallery('Previews', previews)}
    </div>
  );
}
