// “Twelve rules of craft”, rule 8. Drive the built pages through their normal
// routes. Fixture records live only in this browser context.
// “Terminals first” (docs/rebuild-plan.md, 2026-11-28): Home is no screen any more; an agent's entries stand in the
// plan at once with their author and an unseen pair until the person opens the part; challenge points are settled by
// the drawing agent; results are kept automatically and report what stays open; usage is read per agent for
// Settings › Agents (`agents.usage`); stage facts come from `plan.facts` with the lines written.
const { scene } = require('./motion-pages.cjs');
const { sheetStates } = require('./flat-check.cjs');
const sample = (name) => structuredClone(require('../core/proto/samples/reply-' + name + '.json').ok);
const states = ['empty', 'one', 'many', 'longest', 'failing'];
const widths = [360, 720, 1180];
const settings = sheetStates({})
  .filter((s) => s.at)
  .map((s) => s.at);
const sheets = sheetStates({})
  .filter((s) => !s.at)
  .map((s) => s.kind);
const projectViews = ['record', 'board', 'list', 'part', 'challenge', 'project-details', 'package', 'package-edit', 'package-return', 'look', 'registry', 'picture', 'pad', 'draft', 'editor', 'vision', 'build'];
const screens = [
  'startup',
  'agent-menu',
  'later',
  'terminal',
  'result',
  'preview',
  ...projectViews,
  ...settings.map((s) => 'settings-' + s),
  ...sheets,
  'find',
  ...['projects', 'agents', 'voice'].map((s) => 'welcome-' + s),
];
const comparison = [
  'startup',
  'later',
  'terminal',
  'part',
  'look',
  'pad',
  'settings-agents',
  'settings-behaviour',
  'settings-models',
  'settings-about',
];
const long =
  'The rehearsal timer keeps the remaining time visible when the conductor changes the running order during a performance';
const now = Date.UTC(2026, 10, 27, 12);
const picture = { file: 'timer.svg', sentence: 'The rehearsal timer shows the remaining time.' };
const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 120"><rect width="360" height="120" fill="#111113"/><g fill="#f2f2f3" font-family="system-ui"><text x="22" y="38" font-size="14">Rehearsal timer</text><text x="20" y="93" font-size="48">04:32</text></g></svg>';

function fixture(state, screen) {
  const empty = state === 'empty',
    one = state === 'one',
    many = state === 'many',
    longest = state === 'longest',
    failing = state === 'failing';
  const records = scene('busy', { now });
  const project = records.projects[0],
    id = project.id;
  const result = records.thoughts.find((t) => t.workdir);
  const terminal = records.terminals[0];
  const question = records.questions[0];
  const ids = {
    project: id,
    id: terminal.id,
    thought: result.id,
    session: records.sessions[0].id,
    question: question.id,
  };
  project.name = longest ? long : 'Cuegrid';
  records.prefs.push({ id: 'motion_ambient', value: 'still', rev: 1 }, { id: 'setup_hidden', value: true, rev: 1 });
  if (longest) {
    for (const t of records.thoughts) t.text = long;
    for (const q of records.questions) q.prompt = long + '?';
    for (const s of records.sessions) s.name = long;
    Object.assign(records.sessions[0], { local_server: 'http://127.0.0.1:11434/v1', model: long });
  }
  if (empty || one) {
    records.projects = records.projects.filter((p) => p.id === id || p.kind === 'scratch');
    for (const col of ['thoughts', 'sessions', 'terminals', 'results', 'questions', 'agents']) {
      records[col] = empty ? [] : records[col].slice(0, 1);
    }
    records.layouts = [];
    records.glance = {
      ...records.glance,
      working: +one,
      needs_you: records.questions.length,
      done: 0,
      failed: 0,
      question: records.questions[0]?.id ?? null,
    };
    if (screen === 'startup' && empty) project.open = false;
  }
  if ((screen === 'result' || screen === 'later' || screen === 'settle') && (one || (empty && screen === 'result'))) {
    records.thoughts = [result];
    const diffs = records.diffs?.[result.id];
    if (diffs) {
      diffs.files = empty ? [] : diffs.files.slice(0, 1);
      if (empty) diffs.text = '';
    }
  }
  if (screen === 'preview' && empty) records.terminals = [terminal];
  if (failing) {
    records.faults = { 'agents.usage': 'The agent usage could not be read.' };
    if (screen === 'result') records.faults['thought.changes'] = 'The package changes could not be read.';
    if (screen === 'settings-models') records.faults['settings.models'] = 'The local model settings could not be read.';
    if (screen === 'settings-behaviour')
      records.faults['settings.sentences'] = 'The behaviour settings could not be read.';
    records.refuse = 'The project closed before the task was saved.';
    records.glance = { ...records.glance, failed: 1 };
    project.available = false;
    for (const a of records.agents) {
      a.signed_in = false;
      a.note = 'The agent could not sign in.';
    }
    records.speech = {
      supported: true,
      model: 'failed',
      have: 0,
      of: 1600000000,
      error: 'The speech model could not be read.',
    };
    records.screens[terminal.id] = 'The rehearsal command failed.\r\nThe cue sheet could not be read.';
  }
  if (screen.startsWith('settings-')) {
    const set = (id,value) => { records.prefs = records.prefs.filter(p=>p.id!==id).concat({id,value,rev:2}); };
    const words = '京都の設計図 🫖 Répétition — ' + long;
    if (screen === 'settings-thoughts') {
      records.login = {state:one ? 'on' : 'off'};
      if (longest) set('keep_days', 12345);
      if (failing) for (const name of ['host.capture_key','host.login','host.answer_key']) records.faults[name] = 'Host unavailable';
    }
    if (screen === 'settings-about') {
      records.update = empty ? {state:'off'} : failing ? {state:'failed',version:null,why:'Offline'} :
        longest || many ? {state:'available',version:'2.1.326',notes:words.repeat(8)} : {state:'current',version:'2.1.0'};
      if (failing) records.faults.version = 'Version unavailable';
    }
    if (screen === 'settings-projects' && empty) records.projects = records.projects.filter(p=>p.kind!=='folder');
    if (screen === 'settings-behaviour') {
      records.behaviour = {sentences:sample('settings.sentences')};
      if (empty) records.behaviour.sentences = [];
      if (one) records.behaviour.sentences = records.behaviour.sentences.slice(0,1);
      if (longest) records.behaviour.sentences[0].text = words;
    }
    if (screen === 'settings-agents' && longest) records.agents[0].name = words;
    // Usage stands in each agent's row (lead's decision 6): one reading, two agents, a long plan name, or a failed read.
    if (screen === 'settings-agents' && !empty) {
      records.usage = sample('agents.usage');
      if (!one) records.usage.push({agent:'claude',plan:'5-hour window',resets:null,used:41,limit:null,unit:'percent'});
      if (longest) records.usage[0].plan = words;
    }
    if (screen === 'settings-terminal' && longest) set('terminal_font', words);
    if (screen === 'settings-models' && (one || many || longest)) {
      set('own_model',{address:'http://127.0.0.1:11434/v1',model:longest ? words : 'qwen3:4b'});
      records.localAgents = one ? ['codex'] : ['claude','codex'];
      if (!one) set('chatgpt',{state:'signed_in',name:'Rehearsal studio',model:null,error:null});
    }
    if (screen === 'settings-voice' && !failing) {
      records.speech = {supported:true,model:empty?'none':'ready',have:empty?0:574000000,of:574000000,error:null};
      if (many || longest) set('speech_languages',['de','en','fr','pl']);
      if (longest) set('speech_by',{server:'https://speech.example',model:words});
    }
  }
  if (screen === 'find') {
    records.terminals = [terminal];
    records.screens[terminal.id] = (empty ? '' : Array.from({ length: many ? 8 : 1 }, (_, i) =>
      'Cue ' + (i+1) + '  Check rehearsal timer').join('\r\n'));
  }
  if (many && screen === 'startup') {
    for (let i = 1; i < 200; i++)
      records.projects.push({
        ...project,
        id: 'cue-folder-' + i,
        name: 'Rehearsal ' + i,
        folder: '/fixture/rehearsals/' + i,
      });
  }
  if (screen === 'settings-agents' && !empty) {
    records.usage = sample('agents.usage');
    if (!one) records.usage.push({agent:'claude',plan:'Five hours',resets:null,used:41,limit:null,unit:'percent'});
    if (longest) records.usage[0].plan = long;
  }
  if (screen === 'agent-menu')
    records.prefs.push({id:'agent_weights',value:[{agent:'claude',weight:'light',model:'haiku',effort:'low'}],rev:1});
  const body = {
    kind: 'package',
    part: 'part/timer',
    package: { state: 'ready', not_handling: [], cleared_first: [], pieces_to_reuse: [], depends_on: [] },
  };
  // Each entry names who wrote it: the person wrote the purpose and the look, Claude Code drew the part and its flow,
  // Codex wrote the package. "agreed" is only the free mark (lead's decision 3).
  const writers = { purpose: { kind: 'person' }, look: { kind: 'person' }, package: { kind: 'agent', agent: 'codex' } };
  const element = (key, name, text, body, pictures = []) => ({
    agreement: key === 'part/timer' ? 'agreed' : 'unagreed',
    element: { key, name, text, body, pictures, author: writers[body.kind] ?? { kind: 'agent', agent: 'claude' } },
  });
  const purpose = element('purpose', 'Purpose', longest ? long : 'Keep every performer on the same cue.', {
    kind: 'purpose',
  });
  const part = element('part/timer', longest ? long : 'Rehearsal timer', 'Keep the remaining time visible.', {
    kind: 'part',
  });
  const pkg = element(
    'package/timer',
    longest ? long : 'Build the rehearsal timer',
    'Read the remaining time from the stage.',
    body,
  );
  if (!empty) {
    body.package.not_handling = [longest ? long : 'Changing the order of cues.'];
    if (!one) Object.assign(body.package,{cleared_first:['The conductor starts the timer.'],pieces_to_reuse:['The existing cue clock.']});
  }
  const items = [purpose, part];
  if (!empty || screen === 'package') items.push(pkg);
  if (!empty) {
    part.element.pictures = [picture];
    if (!one && screen !== 'picture')
      items.push(
        element(
          'look/timer',
          'Timer face',
          'The digits keep their width.',
          { kind: 'look', at: 'part/timer', tokens: null },
          [],
        ),
      );
  }
  if (!empty && (screen === 'look' || screen === 'project-details')) {
    items.push(
      element('look/digits', 'Type', 'Keep the timer legible from the stage.', {
        kind: 'look',
        at: null,
        tokens: null,
      }),
    );
    if (!one)
      items.push(
        element('look/mood', 'Mood', 'A quiet face for a dark stage.', { kind: 'look', at: null, tokens: null }, [
          picture,
        ]),
      );
  }
  if (!empty && !one) {
    for (let i = 0; i < (many ? 200 : 3); i++)
      items.push(
        element('flow/timer/' + i, longest ? long : 'Cue ' + (i + 1), 'Advance to the next cue.', {
          kind: 'step',
          part: 'part/timer',
        }),
      );
    items.push(element('part/list', 'Cue sheet', 'Keep the cues in performance order.', { kind: 'part' }));
  }
  if (screen === 'list' && !empty && !one) {
    items.push(element('open/stop','Stopped early','How does a stopped cue appear?',{kind:'question',at:part.element.key}));
    for (let i = 2; i < (many ? 200 : 5); i++)
      items.push(element('part/cue-' + i, 'Cue ' + i, 'Keep the stage cue visible.', {kind:'part'}));
  }
  let plan = { project_id: id, rev: 1, items, board: [], unseen: [], next: null };
  // “Realignment”, decisions 1 and 2: the writers' marks and this device's unseen writes, so every picture shows an
  // agent's entry with its mark, a new sign where the person has not looked yet, and the person's own entries plain.
  if (!empty) {
    const by = (key, agent) => { const item = items.find(i => i.element.key === key); if (item) item.element.author = agent ? {kind:'agent',agent} : {kind:'person'}; };
    by('part/timer', 'claude'); by('look/timer', 'codex'); by('package/timer', 'claude'); by('part/list', null); by('purpose', null);
    items.filter(i => i.element.key.startsWith('flow/timer/')).forEach((i, n) => { i.element.author = {kind:'agent',agent:n % 2 ? 'codex' : 'claude'}; });
    if (!one) plan.unseen = [{at:'flow/timer/1',record:'record-new-step'},{at:'look/timer',record:'record-new-look'},{at:'vision/done-when',record:'record-new-vision'},{at:'part/list',record:'record-new-part'}];
    items.find(i => i.element.key === 'part/list') && (items.find(i => i.element.key === 'part/list').agreement = 'unagreed');
  }
  if (!empty && ['board','list','vision','build','record'].includes(screen)) plan.record_version = '1';
  if ((empty && ['board','list','build','vision'].includes(screen)) || screen === 'draft') plan.items = [];
  const vision = [
    element('vision/for-whom','For whom',longest
      ? 'Stage managers calling a rehearsal from the wings and musicians who cannot see the conductor from their stand.'
      : 'The stage manager and the performers.',{kind:'vision'}),
    element('vision/done-when','Done when',longest
      ? 'When the conductor skips a passage, the new cue and remaining time reach every stand before the next entrance.'
      : 'Every stand shows the same cue when the conductor advances.',{kind:'vision'}),
    element('vision/left-out','Left out',longest
      ? 'Ticket sales, seat assignments and rehearsal bookings stay with the theatre. Cuegrid handles the calls on stage.'
      : 'Ticket sales and seating plans.',{kind:'vision'}),
  ];
  if (['vision','draft','board'].includes(screen) && !empty) {
    if (screen === 'draft') {
      // The drawing agent's first draft holds at once: purpose, vision lines and parts stand in the plan with its mark,
      // each new until the person has seen it.
      const entries = [purpose, ...vision, ...items.filter(i => i.element.body.kind === 'part').slice(0, one ? 0 : 3)];
      plan.items = entries.map(({agreement, element}) => ({agreement:'unagreed', element:{...element, pictures:[], author:{kind:'agent',agent:'claude'}}}));
      plan.unseen = plan.items.map(({element}, i) => ({at:element.key, record:'record-draft-'+i}));
    } else if (!one) plan.items.push(...vision);
  }
  const buildRuns = [];
  if (screen === 'build' && !empty) {
    body.package.state = 'ready';
    if (!one) {
      for (const [key,name,state] of [['sheet','Import the cue sheet','kept'],['stands','Show the cue on each stand','ready'],
        ['bell','Sound the interval bell','ready'],['changes','Keep late cue changes','ready']]) {
        const partKey = key === 'sheet' ? 'part/list' : part.element.key;
        plan.items.push(element('package/'+key,longest ? name+' when the conductor changes the running order during a performance' : name,name,{...body,part:partKey,
          package:{...body.package,state,depends_on:key === 'changes' ? ['package/timer'] : []}}));
      }
      const building = records.thoughts.find(t => t.status === 'working');
      if (building) building.created = now - 14 * 60000;
      for (const [key,state,agent,used] of [['sheet','kept','codex',180418],['timer','building','claude',14221],
        ['stands','returned','codex',212098]]) buildRuns.push({package:'package/'+key,state,agent,used,thought:state === 'building' && building ? building.id : key,picture_path:null,result:state==='returned'? result.id:null});
    }
  }
  plan.board = plan.items
    .filter((i) => ['purpose', 'part'].includes(i.element.body.kind))
    .map(({ element }, i) => ({
      key: element.key,
      x: (i % 2) * 490,
      y: Math.floor(i / 2) * 210,
      part: null,
      pin: null,
    }));
  if (screen === 'build' && !empty && !one) plan.board.push({key:'pin/order',part:null,x:0,y:0,
    pin:{body:{kind:'line',from:'part/list',to:'part/timer',relation:'leads-to'},says:'supplies',agent:null}});
  // What an agent wrote that the person has not seen yet: the part's newest flow steps.
  if (many && ['board','list','part','record'].includes(screen))
    plan.unseen = plan.items.filter(i => i.element.key.startsWith('flow/timer/')).slice(0, 2)
      .map(({element}, i) => ({at:element.key, record:'record-'+(i+2)}));
  if (screen === 'board' && !empty && !failing) {
    const list = plan.board.find(i => i.key === 'part/list');
    if (list) { list.x = 490; list.y = 360; }
    const link = longest ? 'https://example.org/rehearsal/' + 'performance-order-'.repeat(8) : 'https://example.org/cues';
    plan.board.push({key:'pin/cue-link', x:0,y:220,part:'part/timer',
      pin:{says:link,agent:null,body:{kind:'note',words:link}}});
    if (many) plan.board.push({key:'pin/cue-quote',x:0,y:334,part:'part/timer',
      pin:{says:'Start at the downbeat.',agent:'claude',body:{kind:'note',words:'Start at the downbeat.'}}});
  }
  records.reads = {
    [project.folder + '/timer.svg']: failing && screen !== 'board'
      ? { err: { code: 'failed', message: 'The timer drawing could not be read.' } }
      : { kind: 'svg', text: svg },
  };
  if (['challenge','board','list','part'].includes(screen)) {
    const lines = [longest ? long : 'The timer can ring while the window is closed.', 'Stopping a rehearsal has no saved state.', 'The flow and the clock show different start times.', 'Which cue ends the rehearsal?'];
    const kinds = ['assumption','gap','contradiction','unclear'];
    const evidence = 'The bell is scheduled in ui/src/workspace/rehearsal/clock-service.ts:130 and the window listens in ui/src/workspace/rehearsal/bell-listener-with-a-long-name.tsx:42.\nClosing the window stops the listener.\nhttps://example.test/rehearsals/bell/schedule?cue=final&window=closed\n'+'The scheduler keeps no state of its own. '.repeat(40);
    plan.challenges = empty || failing ? [] : lines.slice(0, one ? 1 : 4).map((words,i)=>({
      part:'part/timer', at:'part/timer', id:(now-86400000).toString(16).padStart(12,'0').replace(/(.{8})(.{4})/,'$1-$2')+'-7000-8000-00000000000'+i, run:id, agent:'codex',kind:kinds[i],words,
      // The evidence of the first point: lines, a path with its line that must not break, and an address.
      detail:i===0?evidence:undefined,
      resolution:i>1?{state:'answered',words:'The conductor gives the final cue.'}:{state:'open'},
      // The drawing agent answered the settled points (lead's decision 5).
      resolved_by:i>1?{kind:'agent',agent:'claude'}:null,
    }));
  }
  // The board and its part display the same session’s queued edit.
  if (['many','normal'].includes(state) && ['board','part'].includes(screen)) {
    const recipient = {session:ids.session,agent:'claude'};
    plan.activity = {unread:{'flow/timer/1':[recipient],'vision/done-when':[recipient]},
      unplaced:{'src/rehearsal/clock.ts':[recipient]}, different:[]};
    plan.items.find(i=>i.element.key==='flow/timer/0').element.author = {kind:'person'};
  }
  let savedPad;
  const fixtureCall = (name, args = {}) => {
    if(name==='challenge.read') {
      if(failing && screen==='challenge') throw Error('The challenge reading could not be opened.');
      return {running:null,trial:null,reviewer:plan.challenges?.length?'codex':null,reviewed:plan.challenges?.[0]?.id ?? null,changed:!plan.challenges?.length};
    }
    if (name === 'plan.record') {
      if (failing) throw Error('The project record could not be read.');
      const lines = [
        ['claude','returned','Build the rehearsal timer','Package','package/timer',false,0],
        ['you','decided','Keep the tempo between cues','Decision','decided/tempo',true,600000],
        ['codex','drew','the rehearsal sequence','Flow','part/timer',false,3600000],
        ['you','changed','Cue sheet','Part','part/list',false,86400000],
        ['claude','added','the first rehearsal cue','Note','part/timer',false,90000000],
      ].slice(0,empty ? 0 : one ? 1 : 5).map(([who,action,name,tool,place,decision,ago],i) => ({
        id:'record-'+i, when:now-ago, who, action, thing:longest ? long : name, tool,place,decision,
        replaces:decision ? 'Reset each cue' : null,
        // A write keeps the block it replaced, so its line can take the write back (lead's decision 2).
        blocks:action === 'returned' ? [] : [{at:place,file:'parts.md',previous:action === 'added' ? null : '## '+name,previous_after:null,written_digest:'0'.repeat(64)}],
      }));
      return {lines:lines.filter(line => !args.decisions || line.decision),next:null};
    }
    if (name === 'plan.facts') {
      if (failing && screen === 'list') throw Error('The part stages could not be read.');
      if (screen === 'startup' && args.project_id !== id) {
        const build = args.project_id === records.projects[1]?.id;
        return {parts:{},current:build ? 'build' : 'vision',vision_lines_taken:2,vision_lines_written:2,
          total_parts:build ? 6 : 0,tested_parts:0,built_parts:build ? 4 : 0,building_packages:build ? 1 : 0,returned_packages:0,next:null};
      }
      const parts = Object.fromEntries(plan.items.filter(i => i.element.body.kind === 'part').map(({element:e},i) =>
        [e.key, {sketched:true,drawn:e.pictures.length>0 || plan.items.some(s=>['step','state'].includes(s.element.body.kind) && s.element.body.part===e.key),agreed:i<2,tested:false,open_challenges:(plan.challenges ?? []).filter(p=>p.part===e.key && p.resolution.state==='open').length,building:screen!=='challenge' && i===0 && !one && !empty,built:false,changed:i<2 ? now-(1-i)*86400000 : null}]));
      const written = plan.items.filter(i => ['purpose','vision'].includes(i.element.body.kind) && i.element.text.trim()).length;
      return {parts,current:screen === 'build' && buildRuns.length ? 'build' : Object.keys(parts).length ? 'plan' : 'vision', vision_lines_written:written,
        total_parts:Object.keys(parts).length,tested_parts:0,built_parts:0,building_packages:buildRuns.filter(r=>r.state==='building').length,returned_packages:buildRuns.filter(r=>r.state==='returned').length,next:null};
    }
    if (name === 'package.read_result') {
      if (failing) throw Error('The returned brief could not be read.');
      const report = sample('package.read_result');
      return {...report,picture,open:[],built:[longest ? long : 'The timer shows the remaining time.'],
        learned:one ? [] : ['The stage clock supplies the time.'],turned:one ? [] : [{text:'The digits stay fixed in width.',undo:null}],
        package:pkg.element.key,project_id:id,thought_id:result.id};
    }
    if (name === 'plan.read') {
      if (failing && ['editor', 'draft'].includes(screen)) throw Error('The project plan could not be read.');
      return args.since == null ? plan : new Promise(() => {});
    }
    if (name === 'plan.start') return { readme: null, sources: 0, folders: [] };
    if (name === 'settings.project') {
      if (failing) throw Error('The project settings could not be read.');
      return { plan_in_git: !empty, agents_md: !empty };
    }
    if (name === 'picture.pad') {
      if (failing) throw Error('The saved drawing could not be read.');
      // A saved pad comes back as the core gives it: with the next version.
      if (args.set) return (savedPad = { ...args.set, version: args.set.version + 1 });
      if (savedPad) return savedPad;
      if (empty) return null;
      const stroke = (n) => ({
        color: 0,
        points: [
          [95 + n, 100],
          [192 + n, 100],
          [192 + n, 183],
          [95 + n, 183],
          [95 + n, 100],
        ],
      });
      return {
        drawing: 'drawing-1',
        version: 1,
        part: 'part/timer',
        caption: longest ? long : 'Timer face',
        names: ['Timer'],
        colors: ['#b79cf2'],
        strokes: (one ? [0] : [0, 220]).map(stroke),
        labels: [],
        // “The drawing bar”: many holds a small decision drawn with shapes beside the strokes.
        shapes: one ? [] : [
          { kind: 'diamond', color: 1, weight: 2, x: 460, y: 40, w: 140, h: 110, text: 'Signed in?' },
          { kind: 'box', color: 2, weight: 2, x: 470, y: 270, w: 120, h: 60, text: 'Home' },
          { kind: 'arrow', color: 2, weight: 2, x: 530, y: 156, w: 0, h: 108, text: '' },
        ],
      };
    }
    // The written-plan calls: every write holds at once and returns its receipt; seen and take-back answer as the
    // contract says (docs/build/z0.md).
    if (name === 'plan.seen') return {};
    if (name === 'plan.write' && failing && ['vision','package-edit'].includes(screen)) throw Error(screen === 'vision' ? 'The finish changed before it could be saved.' : 'The package changed before it could be saved.');
    if (['plan.write','plan.board_write','plan.take_back'].includes(name)) return {rev:plan.rev,at:now,record:'record-'+name};
    if (name === 'plan.mark' || name === 'plan.write_draft' || name === 'registry.write_review') return {rev:plan.rev};
    if (name === 'challenge.change') return {};
    if (name === 'package.launch') return result.id;
    if (name === 'package.revert_turn') return null;
    if (name === 'registry.watch') return args.since == null ? '1' : new Promise(() => {});
    if (name === 'registry.read') {
      if (failing) throw Error('The code registry could not be read.');
      const reg = sample('registry.read');
      reg.entries = empty ? [] : one ? reg.entries.slice(0, 1) : reg.entries;
      for (const e of reg.entries) {
        if (e.ownership.at) e.ownership.at = part.element.key;
        if (longest) e.code.path = 'src/' + long + '.ts';
      }
      reg.no_part_yet = reg.entries.filter((e) => e.ownership.kind === 'no_part_yet').length;
      return reg;
    }
    if (name === 'package.activity') {
      if (failing && ['package','build'].includes(screen)) throw Error('The package activity could not be read.');
      if (screen === 'build') return {runs:buildRuns,checks:[],messages:[],choose_reviewer:false};
      const runs = ['package-return','result'].includes(screen) && !empty ? [{package:pkg.element.key,thought:result.id,result:sample('package.read_result').id,
        picture_path:project.folder+'/timer.svg',state:'returned'}] : [];
      return { runs, checks: [], messages: [], choose_reviewer: false };
    }
    return null;
  };
  return { records, ids, fixtureCall, id, project, result, plan };
}

module.exports = { states, widths, screens, comparison, projectViews, sheets, settings, now, long, fixture };
