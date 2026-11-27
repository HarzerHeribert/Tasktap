// Exercise the published parts directly, including unmounting a pending read.
import { render } from 'preact';
import { Arrived, Done, Failed, Loading, NeedsYou, Refused, Working } from '../../ui/src/signs';
import { MARKS } from '../../ui/src/marks.ts';
import { Drawing, StageLine, StageMark, tools, type ToolName } from '../../ui/src/drawings';
import '../../ui/src/tokens.css';
import '../../ui/src/parts.css';
import '../../ui/src/workspace/board.css';

const incoming = { revision: 1, seen: false };
function sample(name: string) {
  if (name === 'sign-surfaces') {
    const signs = ['working','loading','transfer','arrived','needs-you','failed','refused','done'];
    return <div class="project-board sign-samples">
      {[false,true].map(card => <section class={card ? 'board-card' : ''}>
        <h2>{card ? 'Card' : 'Board'}</h2>
        {signs.map(sign => <div class="sign-sample"><b>{sign === 'transfer' ? 'Local loading' : sign.replace('-', ' ')}</b>
          <div class={sign === 'transfer' ? 'board-transfer' : ''}>{sample(sign)}</div></div>)}
      </section>)}
    </div>;
  }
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
  // “Package 30”. A part reaching Built, and a thing kept at the press that kept it.
  if (name === 'built' || name === 'building')
    return (
      <span>
        <StageMark facts={{ sketched: true, agreed: true, tested: true, building: true, built: name === 'built' }} /> Steep timer
      </span>
    );
  if (name === 'keep' || name === 'kept')
    return (
      <button class="btn" onClick={() => window.craft('kept')}>
        {name === 'kept' ? <Done>Kept</Done> : 'Keep'}
      </button>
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
declare global {
  interface Window {
    craft(name: string): void;
  }
}
Object.assign(window, {
  craft(name: string) {
    // A part that reaches Built keeps its mark on screen; everything else starts from an empty page.
    if (name !== 'built') render(null, document.querySelector('main')!);
    render(sample(name), document.querySelector('main')!);
  },
});
