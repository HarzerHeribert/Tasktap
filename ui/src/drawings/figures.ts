// “Package 30. Prism, the picked hand”, point 2. The example a tool shows while the pointer rests on it: the same
// hand at the board's size, with the tea shop's words. Each returns the inside of a 300 by 128 drawing; what is lit
// sits in a group `L`, and a line that draws itself in the example's play carries `dr`. Source:
// docs/design/prism-hand.html.
import type { ToolName } from './index.tsx';

const card = (x: number, y: number, w: number, a: string, b: string) =>
  `<g><rect class="cd" x="${x}" y="${y}" width="${w}" height="44" rx="6"/><text x="${x + 12}" y="${y + 19}">${a}</text><text class="m" x="${x + 12}" y="${y + 34}">${b}</text></g>`;
const step = (x: number, y: number, n: number, a: string) =>
  `<g><rect class="cd" x="${x}" y="${y}" width="150" height="30" rx="6"/><text class="k" x="${x + 12}" y="${y + 19}">${n}</text><text x="${x + 28}" y="${y + 19}">${a}</text></g>`;
const lit = (x: string) => '<g class="L" filter="url(#prism-glowx)">' + x + '</g>';

export const figures: Record<ToolName, string> = {
  select:
    card(4, 2, 118, 'Tea list', 'Built') +
    card(140, 56, 124, 'Tea card', 'Building') +
    '<rect class="S dash" x="130" y="46" width="144" height="64" rx="5"/>' +
    lit('<path class="lf" d="M268 102l17 6.6-7.4 3-3 7.4z"/>'),
  note: '<path class="S t" d="M66 12H212l28 28v66a6 6 0 0 1-6 6H66a6 6 0 0 1-6-6V18a6 6 0 0 1 6-6z"/><path class="S" d="M212 12v22a6 6 0 0 0 6 6h22"/><text class="w" x="78" y="68">Oolong steeps at 90 °C,</text><text class="w" x="78" y="88">never at a full boil.</text>',
  pen:
    card(56, 42, 132, 'Tea card', 'Building') +
    lit('<path class="dr" d="M42 66c-8-34 46-44 96-40s74 22 64 46-64 32-108 28-46-8-52-34"/><path class="dr" d="M210 88c12 4 18 10 22 20"/>') +
    '<text class="w" x="210" y="124">bigger photo</text>',
  picture:
    '<rect class="S t" x="70" y="8" width="160" height="96" rx="6"/><path class="S" d="M70 82l42-38 40 36 24-22 54 40"/>' +
    lit('<circle class="lf" cx="186" cy="38" r="10"/>') +
    '<text class="m" x="150" y="122" text-anchor="middle">shop-front.jpg</text>',
  connection:
    card(8, 14, 112, 'Tea list', 'Built') +
    card(180, 70, 112, 'Tea card', 'Building') +
    lit('<path class="dr" d="M120 36c38 0 22 56 60 56"/><circle class="lf" cx="180" cy="92" r="3.5"/>') +
    '<text class="m" x="160" y="52">opens</text>',
  flow:
    step(8, 6, 1, 'Pick a tea') +
    step(72, 49, 2, 'Set the strength') +
    step(136, 92, 3, 'Start the steep') +
    lit('<path class="dr" d="M28 36v22a6 6 0 0 0 6 6h38"/><path class="dr" d="M92 79v22a6 6 0 0 0 6 6h38"/>'),
  states:
    '<text class="m" x="150" y="14" text-anchor="middle">Steep timer</text><circle class="S" cx="150" cy="62" r="15"/><circle class="S" cx="254" cy="62" r="15"/><path class="S" d="M62 50q36-20 72 0M126 50.1l8-.1-4.1-6.9M166 50q36-20 72 0M230 50.1l8-.1-4.1-6.9M238 76q-88 34-176 0M67 82.2L62 76l7.9-1.2"/>' +
    lit('<circle class="lf" cx="46" cy="62" r="15.5"/>') +
    '<text x="46" y="118" text-anchor="middle">Idle</text><text class="m" x="150" y="118" text-anchor="middle">Steeping</text><text class="m" x="254" y="118" text-anchor="middle">Done</text>',
  look:
    '<rect class="S t" x="92" y="4" width="116" height="120" rx="10"/><path class="S" d="M92 28h116"/><text x="104" y="21">Sencha</text>' +
    lit('<rect class="lf" x="104" y="38" width="92" height="38" rx="5"/><path class="dr" d="M104 90h50"/><path class="dr" d="M104 104h34"/>') +
    '<rect class="S" x="162" y="94" width="34" height="18" rx="4"/>',
  decision:
    '<text x="8" y="42">Sound at the end?</text><path class="S" d="M8 64h84"/><path class="S t" d="M104 52l12 12-12 12-12-12z"/><path class="S dash" opacity=".6" d="M116 64c30 0 20 36 50 36h34"/>' +
    lit('<path class="dr" d="M116 64c30 0 20-36 50-36h28"/><circle class="lf" cx="200" cy="28" r="5"/>') +
    '<text class="w" x="214" y="32">Chime</text><text class="m" x="208" y="104">Silent</text>',
  package:
    lit('<rect class="lf" x="100" y="6" width="13" height="13" rx="3"/><rect class="lf" x="143" y="0" width="13" height="13" rx="3"/><rect class="lf" x="186" y="8" width="13" height="13" rx="3"/>') +
    '<rect class="S t" x="80" y="34" width="140" height="88" rx="6"/><path class="S" d="M80 58h140"/>' +
    lit('<path class="dr" d="M150 34v40"/>') +
    '<text x="150" y="96" text-anchor="middle">Steep timer</text><text class="m" x="150" y="112" text-anchor="middle">3 pieces for Codex</text>',
  challenge:
    '<path class="S t" d="M188 70v22a6 6 0 0 1-6 6H46a6 6 0 0 1-6-6V40a6 6 0 0 1 6-6h108"/><text x="52" y="60">Steep timer</text><text class="m" x="52" y="78">Tested</text>' +
    lit('<path class="dr" d="M246 2l-58 40"/><circle class="lf" cx="181" cy="47" r="5.5"/>') +
    '<text class="w" x="40" y="122">What if the phone sleeps mid-steep?</text>',
};
