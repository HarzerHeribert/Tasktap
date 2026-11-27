// Exercise the published parts directly, including unmounting a pending read.
import { render } from 'preact';
import { Arrived, Done, Failed, Loading, NeedsYou, Refused, Working } from '../../ui/src/signs';
import { MARKS } from '../../ui/src/marks.ts';
import { Drawing, StageLine, StageMark, tools, type ToolName } from '../../ui/src/drawings';
import '../../ui/src/tokens.css';
import '../../ui/src/parts.css';

const incoming = { revision: 1, seen: false };
function sample(name: string) {
  if (name === 'same-arrival') return <Arrived arrival={incoming} />;
  if (name === 'transfer')
    return (
      <Loading
        local
        label="Download"
        transfer={{
          have: 50,
          total: 100,
          stop: () => document.querySelector('main')!.setAttribute('data-stopped', 'true'),
        }}
      />
    );
  if (name === 'working')
    return (
      <span>
        <Working>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d={MARKS.claude} />
          </svg>
        </Working>{' '}
        Claude Code is working
      </span>
    );
  if (name === 'loading' || name === 'loading-spin')
    return <Loading label="Reading Cuegrid" local={name === 'loading-spin'} />;
  if (name === 'arrived')
    return (
      <span>
        Timer face <Arrived />
      </span>
    );
  if (name === 'refused')
    return (
      <>
        <input data-refused="true" aria-label="Part name" placeholder="Part name" value="" />
        <Refused>Enter the part’s name.</Refused>
      </>
    );
  if (name === 'done')
    return (
      <button class="btn">
        <Done>Kept</Done>
      </button>
    );
  if (name === 'failed')
    return (
      <Failed>
        The drawing could not be read. <button>Read again</button>
      </Failed>
    );
  if (name === 'needs-you')
    return (
      <button>
        <NeedsYou /> Answer
      </button>
    );
  if (name === 'stages')
    return (
      <>
        <StageLine
          facts={{
            current: 'plan',
            vision_lines_taken: 1,
            tested_parts: 0,
            total_parts: 1,
            built_parts: 0,
            building_packages: 0,
            returned_packages: 0,
            parts: {},
            next: null,
          }}
          open={() => {}}
        />
        <StageMark facts={{ sketched: true, agreed: true, tested: false, building: true, built: false }} />
      </>
    );
  if (name === 'board') return <Drawing name="board" />;
  if (tools.includes(name as ToolName))
    return (
      <span>
        <Drawing name={name as ToolName} play={1} />
        {name}
      </span>
    );
  return null;
}
Object.assign(window, {
  craft(name: string) {
    render(null, document.querySelector('main')!);
    render(sample(name), document.querySelector('main')!);
  },
});
