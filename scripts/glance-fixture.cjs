// “Same page”, 3.5: a project of six parts for the board's cards at a glance. The surface holds three mocks and a flow;
// the core is a backend (two diagrams, a proof, two rules); the menu bar icon has Claude Code working on it and five
// entries new to this device; the window has Codex working on it; speech holds one flow; the record is only a name.
// `glancePlan` replaces a craft scene's plan in place; `glanceFiles` puts the pictures where the window reads them.
const claude = { kind: 'agent', agent: 'claude' }, codex = { kind: 'agent', agent: 'codex' }, you = { kind: 'person' };
const entry = (key, name, text, body, author) => ({ agreement: 'unagreed', element: { key, name, text, body, pictures: [], author } });
const card = (key, x, y) => ({ key, x, y, part: null, pin: null });
const tie = (n, from, to, says) => ({ key: 'pin/0193a4b2-7c00-7000-8000-00000000090' + n, x: 0, y: 0, part: null,
  pin: { agent: 'claude', author: claude, says, body: { kind: 'line', from, to, relation: 'joins' } } });
const board = (key, kind, name, group) => ({ key, kind, name, group });
const S = 'part/surface', C = 'part/core', M = 'part/menu', W = 'part/window', P = 'part/speech', R = 'part/record';
const art = (tone, mark) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 170"><rect width="280" height="170" fill="#16171a"/>` +
  `<rect x="18" y="18" width="244" height="22" rx="4" fill="${tone}" opacity=".55"/><rect x="18" y="52" width="150" height="100" rx="4" fill="#26272c"/>${mark}</svg>`;
const files = {
  'surface-board.svg': art('#7b92c4', '<rect x="180" y="52" width="82" height="46" rx="4" fill="#7b92c4" opacity=".4"/>'),
  'surface-part.svg': art('#a9c0df', '<circle cx="222" cy="120" r="30" fill="#a58aa6" opacity=".5"/>'),
  'surface-list.svg': art('#b98a5e', '<rect x="180" y="52" width="82" height="100" rx="4" fill="#b98a5e" opacity=".35"/>'),
  'menu-idle.svg': art('#e9edf5', '<path d="M60 60h30l-22 70H38z" fill="#e9edf5"/>'),
  'menu-busy.svg': art('#a9c0df', '<path d="M60 60h30l-22 70H38z" fill="#a9c0df"/><circle cx="200" cy="100" r="22" fill="#7b92c4"/>'),
  'menu-dark.svg': art('#7c7d84', '<path d="M60 60h30l-22 70H38z" fill="#7c7d84"/>'),
  'window-main.svg': art('#7b92c4', '<rect x="180" y="52" width="82" height="100" rx="4" fill="#a9c0df" opacity=".4"/>'),
};

function glancePlan(plan) {
  plan.items = [
    entry(S, 'Project surface', 'Show the plan to the person.', { kind: 'part' }, claude),
    entry(C, 'Core', 'Keep the plan and serve it.', { kind: 'part' }, claude),
    entry(M, 'Menu bar icon', 'Say what the agents are doing.', { kind: 'part' }, claude),
    entry(W, 'Workspace window', 'Hold the panes.', { kind: 'part' }, codex),
    entry(P, 'Speech', 'Turn speech into a task.', { kind: 'part' }, you),
    entry(R, 'Record', 'Keep what happened.', { kind: 'part' }, you),
    entry('flow/menu/a', 'Click the icon', 'The menu opens.', { kind: 'step', part: M }, claude),
    entry('flow/menu/b', 'Pick a task', 'The window comes forward.', { kind: 'step', part: M }, claude),
    entry('decided/core/store', 'Plain files', 'The plan stays in plain files the person can read.', { kind: 'decision', at: C, ground: { kind: 'because', evidence: 'record/0193a4b2' } }, claude),
    entry('decided/core/aim', 'Lean', 'The core stays as lean as possible.', { kind: 'decision', at: C }, you),
    entry('decided/core/free', 'No ground', 'An agent wrote this rule without a ground.', { kind: 'decision', at: C }, codex),
  ];
  plan.board = [card(S, 0, 110), card(C, 340, 0), card(M, 680, 0), card(W, 340, 290), card(P, 700, 230), card(R, 700, 470),
    tie('1', S, C, 'reads'), tie('2', S, W, 'holds'), tie('3', P, W, 'feeds')];
  plan.canvases = [
    { part: S, groups: ['Mocks', 'Flow'], boards: [board('flow/surface', 'flow', 'From the plan to a card', 'Flow'),
      board('picture/surface-board.svg', 'mock', 'The board', 'Mocks'), board('picture/surface-part.svg', 'mock', 'A part', 'Mocks'), board('picture/surface-list.svg', 'mock', 'The list', 'Mocks')] },
    { part: C, groups: ['States', 'Architecture', 'Proofs'], boards: [board('states/core', 'states', 'The plan file', 'States'),
      board('architecture/core', 'architecture', 'What talks to the core', 'Architecture'), board('proof/core/read', 'proof', 'Reads the plan', 'Proofs')] },
    { part: M, groups: ['Mocks'], boards: [board('picture/menu-idle.svg', 'mock', 'Idle', 'Mocks'), board('picture/menu-busy.svg', 'mock', 'Busy', 'Mocks'),
      board('picture/menu-dark.svg', 'mock', 'Dark bar', 'Mocks')] },
    { part: W, groups: ['Flow', 'Mocks'], boards: [board('flow/window', 'flow', 'Opening a pane', 'Flow'), board('picture/window-main.svg', 'mock', 'The window', 'Mocks')] },
    { part: P, groups: ['Flow'], boards: [board('flow/speech', 'flow', 'From speech to a task', 'Flow')] },
  ];
  plan.working = {
    [M]: [{ session: '0193a4b2-7c00-7000-8000-0000000000a1', terminal: null, agent: 'claude' }],
    [W]: [{ session: '0193a4b2-7c00-7000-8000-0000000000a2', terminal: null, agent: 'codex' }],
  };
  plan.challenges = [{ id: '0193a4b2-7c00-7000-8000-0000000000c1', run: '0193a4b2-7c00-7000-8000-0000000000c9', part: W, at: W, kind: 'gap', agent: 'codex',
    resolution: { state: 'open' }, words: 'Nothing says which pane gets the focus.' }];
  // Five entries of the menu bar icon are new to this device; one entry of the surface is too, and an old one of the record is not.
  plan.unseen = ['picture/menu-idle.svg', 'picture/menu-busy.svg', 'picture/menu-dark.svg', 'flow/menu/a', 'flow/menu/b']
    .map((at, i) => ({ at, record: 'record-glance-' + i, session: '0193a4b2-7c00-7000-8000-0000000000a1' }));
  plan.activity = undefined;
  plan.record_version = '1';
  return plan;
}
function glanceFiles(records, folder) {
  for (const [name, text] of Object.entries(files)) (records.reads ??= {})[folder + '/' + name] = { kind: 'svg', text };
}
module.exports = { glancePlan, glanceFiles, parts: { S, C, M, W, P, R } };
