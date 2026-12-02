(function fakeRuntime({ label, records: records0, welcome, terms, keys: ownKeys }) {
  const callbacks = new Map();
  let nextCb = 1;
  const listeners = new Map(); // event -> [{handler, id}]
  let channel = 0, index = 0, rev = 100, nextEvent = 1;
  const records = records0;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const deliver = (obj) => {
    const p = enc.encode(JSON.stringify(obj)), out = new Uint8Array(5 + p.length);
    new DataView(out.buffer).setUint32(0, p.length + 1, true);
    out.set(p, 5);
    callbacks.get(channel)({ index: index++, message: out.buffer });
  };
  // `lateMs` (or SLOW_CORE in the environment): everything the core says comes that much later, in its order, as a
  // core that is far away or busy says it.
  const afterTransit = (send) => records.lateMs ? setTimeout(send, records.lateMs) : send();
  const toCore = (obj) => afterTransit(() => deliver(obj));
  const push = (change) => {
    for (const set of change.sets || []) {
      if (set.c === 'glance') { records.glance = set.put[set.put.length - 1]; continue; }
      let rows = (records[set.c] || []).filter((r) => !(set.del || []).includes(r.id));
      for (const row of set.put || []) rows = rows.filter((r) => r.id !== row.id).concat(row);
      records[set.c] = rows;
    }
    toCore(change);
  };
  const reply = (id, ok) => toCore({ t: 'reply', id, ok: ok === undefined ? null : ok });
  // A stream's bytes: kind 1, the stream id, the data.
  let nextStream = 1;
  const heard = {};
  const toStream = (s, text) => {
    const p = typeof text === 'string' ? enc.encode(text) : text, out = new Uint8Array(9 + p.length);
    new DataView(out.buffer).setUint32(0, p.length + 5, true);
    out[4] = 1;
    new DataView(out.buffer).setUint32(5, s, true);
    out.set(p, 9);
    // The open reply, bytes and close travel in order even when the fixture delays the wire.
    afterTransit(() => callbacks.get(channel)({ index: index++, message: out.buffer }));
  };
  const calls = [];
  // What every `put` asked for, in order (settings-rows-check.cjs).
  const puts = [];
  // The sizes terminals were opened at and asked to take, in order (terminal-size-check.cjs).
  const sizes = [];
  // The rule of a shortcut (core/proto Shortcut::refused), in small: what a scene needs of it.
  const refused = (k) => (!/^(Key[A-Z]|Digit\d|F\d+|Space|Enter|Tab|Escape|Backspace|Delete|Arrow\w+|Minus|Equal|Comma|Period|Slash)$/.test(k.code) ? 'That is not a key a shortcut can end in'
    : !(k.control || k.alt || k.meta) ? 'A shortcut needs Control, Option (Alt) or Command (the Windows key) held with its key'
      : k.meta && !k.control && !k.alt && ['Space', 'Tab', 'KeyQ', 'KeyW', 'KeyL'].includes(k.code) ? 'The system keeps that combination for itself' : null);
  // What a dictation was heard as: it failed, its words are for a field, or it is its thought.
  const heardAs = (d, said) => {
    const row = (x, del) => push({ t: 'change', rev: ++rev, sets: [{ c: 'dictations', ...(del ? { del: [x.id] } : { put: [{ ...x, rev }] }) }] });
    if (said.error) return row({ ...d, phase: 'failed', level: 0, text: said.text || '', error: said.error });
    if (d.target.kind === 'text') return row({ ...d, phase: 'heard', level: 0, text: said.text });
    row(d, true);
    const now = Date.now(), project = d.target.mode === 'note' ? null : d.target.project_id || d.target.view || null;
    const state = project ? 'working' : 'captured';
    push({ t: 'change', rev: ++rev, sets: [{ c: 'thoughts', put: [{ id: d.target.id, rev, text: said.text, strokes: [], source: 'voice',
      mode: project ? 'ask' : 'note', phase: state, status: state, reason: null, live: !!project, project_id: project, session_id: null,
      brief: said.text, route: null, placed: project ? 'picked' : null, agent: d.target.agent || 'claude', model: null, workdir: null,
      hold_until: null, read: false, created: now, updated: now }] }] });
  };
  const answer = (call) => {
    const { id, name, args } = call;
    calls.push(name);
    if (records.pendingReads?.includes(name)) return;
    if (records.faults?.[name]) return toCore({ t:'reply',id,err:{code:'failed',message:records.faults[name]} });
    if (name === 'core.status') return reply(id, records.coreStatus);
    if (name === 'core.retire') {
      (window.__fake.retirements ??= []).push(args.when);
      return reply(id, null);
    }
    if (name === 'put') puts.push(args);
    // A core of 2.0.0 (`earlier`), as an update leaves it running: what it does not know it refuses, as it refuses it.
    const old = welcome.earlier;
    if (old?.calls.includes(name)) return toCore({ t: 'reply', id, err: { code: 'unknown', message: `no call ${name}` } });
    if (old && name === 'put' && args.c === 'prefs' && old.prefs.includes(args.id)) return toCore({ t: 'reply', id, err: { code: 'invalid', message: `unknown variant \`${args.id}\`` } });
    // “Terminals first” (docs/build/z0.md): usage per agent for Settings › Agents (`usage`), the project the window opens
    // into (`startup`, else the remembered project while it is open, else the newest open folder), and Behaviour's
    // sentences on their own.
    if (name === 'agents.usage') return reply(id, records.usage ?? []);
    if (name === 'project.startup') {
      if (records.startup !== undefined) return reply(id, records.startup);
      const folders = (records.projects || []).filter((p) => p.open !== false && p.kind === 'folder');
      return reply(id, folders.some((p) => p.id === args.last) ? args.last : (folders.map((p) => p.id).sort().at(-1) ?? null));
    }
    if (name === 'settings.sentences') {
      const current = records.behaviour ?? terms.behaviour;
      if (args.set) {
        const { sentences, expected_sentences } = args.set;
        if (expected_sentences && JSON.stringify(expected_sentences) !== JSON.stringify(current.sentences))
          return toCore({t:'reply',id,err:{code:'conflict',message:'The start sentences changed in another window.'}});
        if (sentences.some((s) => !s.text.trim())) return toCore({t:'reply',id,err:{code:'invalid',message:'A start sentence is empty.'}});
        records.behaviour = { ...current, sentences };
      }
      return reply(id, (records.behaviour ?? terms.behaviour).sentences);
    }
    if (name === 'thought.read') {
      const row = records.thoughts?.find(t => t.id === args.id);
      if (row && !row.read) {
        Object.assign(row, { read: true, rev: ++rev });
        push({ t: 'change', rev, sets: [{ c: 'thoughts', put: [row] }] });
      }
      return reply(id, null);
    }
    if (name === 'project.live') {
      // A page beside a real service (records.liveFromService) reads the service's own marks as they come and go.
      if (window.__projectFixture && records.liveFromService) return void window.__projectFixture(name,args).then(v => reply(id,v), e => toCore({t:'reply',id,err:{code:'failed',message:String(e)}}));
      if (args.since == null) reply(id,{version:'1',marks:records.liveMarks ?? []});
      return;
    }
    if (name === 'project.view') return reply(id,null);
    if (name === 'plan.facts') {
      const fallback = {current:'vision',vision_lines_written:0,total_parts:0,tested_parts:0,built_parts:0,
        building_packages:0,returned_packages:0,parts:{},next:null};
      return window.__projectFixture
        ? void window.__projectFixture(name,args).then(v => reply(id,v ?? records.stages?.[args.project_id] ?? fallback), e => toCore({t:'reply',id,err:{code:'failed',message:String(e)}}))
        : reply(id,records.stages?.[args.project_id] ?? fallback);
    }
    if (window.__projectFixture && (/^registry\./.test(name) || name === 'helper.part' || name === 'usage.read')) return void window.__projectFixture(name,args).then(v => reply(id,v), e => toCore({t:'reply',id,err:{code:'failed',message:String(e)}}));
    if (/^challenge\.|^package\.|^plan\.|^picture\.(pad|draw|review)$|^settings\.project$|^helper\.(draft|picture)$/.test(name)) {
      if (window.__projectFixture) return void window.__projectFixture(name, args).then((v) => reply(id, v),
        (e) => toCore({ t: 'reply', id, err: { code: 'failed', message: e instanceof Error ? e.message : String(e) } }));
      if (name === 'plan.start') return reply(id, {readme:null,sources:0,folders:[]});
      if (name === 'plan.read' && args.since != null) return;
      if (name === 'plan.read' && records.projectPlan?.project_id === args.project_id) return reply(id,records.projectPlan);
      if (name === 'challenge.read') return reply(id,{running:null,trial:null,reviewer:null,reviewed:null,changed:false});
      if (name === 'plan.record') return reply(id,{lines:[],next:null});
      if (name === 'plan.read') return reply(id, { project_id: args.project_id, rev: 1, items: [], next: null, unseen: [] });
      if (name === 'plan.seen' || name === 'challenge.change') return reply(id, {});
      if (name === 'settings.project') return reply(id, args.set || { plan_in_git: true, agents_md: true });
      if (name === 'package.activity') return reply(id, { runs: [], checks: [], messages: [], choose_reviewer: false });
      if (name === 'helper.draft' || name === 'helper.picture') return reply(id, null);
    }
    if (name === 'terminal.open' || name === 'terminal.resize') {
      const {cols, rows} = args;
      sizes.push({ call: name, id: args.id, cols, rows });
      const terminal = records.terminals?.find(t => t.id === args.id);
      if (terminal && (cols !== terminal.cols || rows !== terminal.rows))
        push({t:'change', rev:++rev, sets:[{c:'terminals',put:[{...terminal, rev, cols, rows}]}]});
      if (name === 'terminal.resize') return reply(id, null);
    }
    // A terminal's screen from `screens`, a diff from `diffs`; the page's own history call gets an empty page.
    if (name === 'terminal.open') {
      const s = nextStream++;
      reply(id, { s, credit: 1 << 20, from: 0 });
      const text = (records.screens || {})[args.id];
      if (text) setTimeout(() => toStream(s, text.replace(/\n/g, '\r\n')), 0);
      return;
    }
    if (name === 'thought.changes') {
      const s = nextStream++, d = (records.diffs || {})[args.id] || { files: [], text: '' };
      reply(id, { stream: { s, credit: 0 }, files: d.files, more: 0, size: d.text.length, cut: false });
      setTimeout(() => (toStream(s, d.text), toCore({ t: 'close', s, why: 'done' })), 0);
      return;
    }
    // Previews (design §9): `preview.open` under the rule in small (a web address of this machine; a path `files` says
    // exists; eight beside a terminal), and `file.read` from `reads`, by the file's whole path: what it is (`kind`),
    // its `text` or its bytes in base64 (`b64`), whether it is `cut`, its `stamp`, or the refusal (`err`).
    const refuse = (code, message) => toCore({ t: 'reply', id, err: { code, message } });
    if (name === 'preview.open') {
      const web = /^https?:\/\//i.test(args.target), local = /^https?:\/\/(localhost|127\.\d+\.\d+\.\d+|\[::1\])(:\d+)?([/?#]|$)/i.test(args.target);
      if (web && !local) return refuse('invalid', 'A preview shows web addresses of this machine only: this one opens in the browser');
      const real = web ? args.target : (records.files || {})[args.target];
      if (!real) return refuse('gone', `${args.target} does not exist`);
      const of = (records.previews || []).filter((p) => p.terminal_id === args.terminal), had = of.find((p) => p.target === real);
      if (!had && of.length >= 8) return refuse('conflict', 'This terminal has 8 previews open already: close one first');
      const row = had || { id: `019a8b6c-7d10-7000-9000-${String(++rev).padStart(12, '0')}`, rev, terminal_id: args.terminal, kind: web ? 'web' : 'file', target: real,
        title: web ? new URL(real).host : real.split('/').pop(), by: 'person' };
      if (!had) push({ t: 'change', rev, sets: [{ c: 'previews', put: [row] }] });
      return reply(id, row.id);
    }
    if (name === 'delete' && args.c === 'previews') return push({ t: 'change', rev: ++rev, sets: [{ c: 'previews', del: [args.id] }] }), reply(id, null);
    if (name === 'file.read') {
      const sendFile = (f) => {
      if (!f) return refuse('gone', `${args.path} does not exist`);
      if (f.err) return refuse(f.err.code, f.err.message);
      const bytes = f.b64 ? Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0)) : enc.encode(f.text || ''), stamp = f.stamp || '1-' + bytes.length;
      const said = { size: f.size || bytes.length, kind: f.kind, encoding: f.b64 ? null : 'utf-8', cut: !!f.cut, stamp };
      if (args.unless === stamp || f.kind === 'other') return reply(id, { ...said, stream: null });
      const s = nextStream++;
      reply(id, { ...said, stream: { s, credit: 0 } });
      return void setTimeout(() => (toStream(s, bytes), toCore({ t: 'close', s, why: 'done' })), f.ms || 0);
      };
      if (records.pictureFiles) return void window.__projectFixture('fixture.file', args).then(sendFile, () => sendFile(null));
      return sendFile((records.reads || {})[args.path]);
    }
    if (name === 'history') {
      const match = records.historyPages?.find(p => p.before === (args.before ?? null) && p.after === (args.after ?? null));
      return reply(id, match?.page ?? ((!args.before && records.history) || { thoughts: [], questions: [], results: [] }));
    }
    // What a model that places thoughts and a speech service are sent, as the core says it.
    if (name === 'route.terms') {
      const mine = (records.prefs || []).find((p) => p.id === 'own_model')?.value;
      return reply(id, { ...terms.route, tools: records.tools || [...terms.route.tools, ...(mine ? [{ agent: 'own', model: mine.model, pays: 'plan', ms: null }] : [])] });
    }
    // The sign-in with ChatGPT (core chatgpt.rs): the address of OpenAI's page, and the wait for the browser, one at a
    // time; the check pushes how it ends. Signing out clears the sign-in.
    if (name === 'chatgpt.sign_in' || name === 'chatgpt.sign_out') {
      const set = (key, value) => {
        rev++;
        records.prefs = (records.prefs || []).filter((p) => p.id !== key).concat(value === undefined ? [] : [{ id: key, value, rev }]);
        push({ t: 'change', rev, sets: [{ c: 'prefs', ...(value === undefined ? { del: [key] } : { put: [{ id: key, value, rev }] }) }] });
      };
      const now = (key) => (records.prefs || []).find((p) => p.id === key)?.value;
      if (name === 'chatgpt.sign_out') {
        set('chatgpt', null);
        return reply(id, null);
      }
      if (now('chatgpt')?.state === 'waiting') return toCore({ t: 'reply', id, err: { code: 'conflict', message: 'a sign-in with ChatGPT is waiting for the browser already' } });
      set('chatgpt', { state: 'waiting', model: null, name: null, error: null });
      return reply(id, 'https://auth.openai.com/api/accounts/authorize?client_id=dynamic_agent_client&state=fake');
    }
    if (name === 'speech.terms') return reply(id, terms.speech);
    // The placing record's count, and its clearing (`records.placings`).
    if (name === 'placings.count') return reply(id, records.placings ?? 0);
    if (name === 'placings.clear') return (records.placings = 0), reply(id, null);
    const pref = (key, value) => {
      rev++;
      records.prefs = (records.prefs || []).filter((p) => p.id !== key);
      if (value !== undefined) records.prefs.push({ id: key, value, rev });
      push({ t: 'change', rev, sets: [{ c: 'prefs', ...(value === undefined ? { del: [key] } : { put: [{ id: key, value, rev }] }) }] });
    };
    const keys = () => ((records.prefs || []).find((p) => p.id === 'keys') || { value: [] }).value;
    // The own model (core own.rs): the models a server lists (`records.servers`, by address; one not there does not
    // answer), setting it up (the preference, a key's address in `keys`, and its row first in the agreement) and taking it away.
    if (name === 'own_model.list') {
      (window.__fake.listed ??= []).push(args);
      const models = (records.servers || {})[args.address];
      return models ? reply(id, { models }) : refuse('failed', 'the server could not be reached');
    }
    if (name === 'own_model.set' || name === 'own_model.remove') {
      pref('own_model', name === 'own_model.set' ? { address: args.address, model: args.model } : null);
      if (args.key) pref('keys', [...keys().filter((s) => s !== args.address), args.address]);
      return reply(id, null);
    }
    if (name === 'delete' && args.c === 'prefs') return pref(args.id), reply(id, null);
    if (name === 'key.set') return pref('keys', [...keys().filter((s) => s !== args.server), args.server]), reply(id, null);
    if (name === 'key.remove') return pref('keys', keys().filter((s) => s !== args.server)), reply(id, null);
    // A dictation: its row, a stream for the recording whose bytes are kept for the checks and whose loudest
    // sample is the row's level, as the core's is; then what `hears` says it was heard as.
    const row = (d, del) => push({ t: 'change', rev: ++rev, sets: [{ c: 'dictations', ...(del ? { del: [d.id] } : { put: [{ ...d, rev }] }) }] });
    const dictation = (i) => (records.dictations || []).find((d) => d.id === i);
    // With no speech service chosen the recorder writes it down itself (`local`): no stream, and its reports are
    // the row's level and words while it records, and the transcript once it has finished.
    if (name === 'dictation.start' && args.local && !(records.prefs || []).some((p) => p.id === 'speech_by' && p.value)) {
      row({ id: args.id, phase: 'recording', text: '', level: 0, target: args.target, error: null });
      return reply(id, { stream: null, seconds: 300 });
    }
    if (name === 'dictation.report') {
      const d = dictation(args.id);
      if (d && d.phase === 'recording') row({ ...d, ...(args.text === undefined ? {} : { text: args.text }), ...(args.level === undefined ? {} : { level: args.level }) });
      else if (d && d.phase === 'transcribing' && d.local && args.text !== undefined) heardAs(d, args.text ? { text: args.text } : { error: 'Nothing was heard' });
      return reply(id, null);
    }
    if (name === 'dictation.start') {
      const s = nextStream++;
      heard[s] = { id: args.id, bytes: [], peak: 0, since: 0 };
      row({ id: args.id, phase: 'recording', text: '', level: 0, target: args.target, error: null });
      return reply(id, { stream: { s, credit: 9600000 }, seconds: 300 });
    }
    if (name === 'dictation.finish') {
      const was = dictation(args.id), said = records.hears || { text: 'Make the header stay on one line' };
      // `as: "text"`: what was started for a thought is only heard.
      const d = args.as === 'text' ? { ...was, target: { kind: 'text' } } : was;
      const local = !Object.values(heard).some((h) => h.id === args.id);
      row({ ...d, phase: 'transcribing', level: 0, local });
      // The recorder's own transcript is waited for; a service's comes by itself.
      if (!local) setTimeout(() => dictation(args.id) && heardAs(d, said), said.ms || 600);
      return reply(id, null);
    }
    if (name === 'dictation.cancel') return dictation(args.id) && row(dictation(args.id), true), reply(id, null);
    // The live target: the core's ranking by the text (`records.liveGuesses`, else none), and the model's preview by the text
    // (`records.livePreviews`: the choices, and `ms` the answer is late by; a text not there gets none). Every preview asked
    // is kept in `window.__fake.previewed`; a preview that is dropped answers none, as the core does.
    if (name === 'route.guess') return reply(id, { to: (records.liveGuesses || {})[args.text] ?? null });
    if (name === 'route.preview') {
      (window.__fake.previewed ??= []).push(args);
      const p = (records.livePreviews || {})[args.text];
      // As the core sends it: a last word still being written that looks like a key's start is held back (core preview.rs
      // `looks_like_key`), and the answer is then for fewer words (`whole` false).
      const last = args.text.trim().split(/\s+/).pop() || '', unfinished = !/\s$/.test(args.text);
      const key = /^(sk-|ghp_|gho_|xox|AKIA|eyJ)/.test(last) || (last.length >= 12 && /[A-Za-z]/.test(last) && /[0-9]/.test(last) && !/[\/.]/.test(last));
      return void setTimeout(() => ((window.__fake.previewedAt ??= []).push(performance.now()), reply(id, { choices: p ? p.choices : [], whole: !(unfinished && key) })), p?.ms || 0);
    }
    // `hints`: where the router would send a text typed, by the text; else nothing is said.
    if (name === 'models.agents') return reply(id, records.localAgents || []);
    if (name === 'settings.models') {
      const defaults = {helper:null, jobs:{first_draft:true,loose_code:true,sentence_picture:true,fresh_eyes:true,result_line:true},agents_model:null,disabled_agents:[]};
      if (args.set) pref('model_choices',args.set);
      const value = key => (records.prefs || []).find(p=>p.id===key)?.value;
      return reply(id,{choices:args.set || value('model_choices') || defaults, local:value('own_model') || null, chatgpt:value('chatgpt') || null});
    }
    if (name === 'registry.watch') { if (args.since == null) reply(id,'1'); return; }
    if (name === 'registry.read') return reply(id, {entries: records.registry || [], next: null, no_part_yet: 0});
    if (name === 'route.hint') return reply(id, (records.hints || {})[args.text] ?? null);
    // `hold`: a capture is never answered, so the field stays as it is while a thought is on its way.
    if (name === 'thought.capture') window.__fake.sent = args;
    if (name === 'thought.capture' && records.pictureFiles) return void window.__projectFixture(name, args).then(v => reply(id, v), e => refuse('failed', String(e)));
    if (name === 'thought.capture' && records.hold) return;
    // `slow`: a capture is answered that many milliseconds later, as a core that is far away or busy answers;
    // `refuse`: with that refusal.
    if (name === 'thought.capture' && (records.slow || records.refuse)) return void setTimeout(() => (records.refuse ? toCore({ t: 'reply', id, err: { code: 'failed', message: records.refuse } }) : reply(id, null)), records.slow || 0);
    // A thought saved for later is kept as the core keeps it, so the page can show where it landed; and with `keep`,
    // one left to the router that names no place, as the match on names keeps it.
    if (name === 'thought.update') window.__fake.updated = args;
    // A folder the person chose in the panel becomes a workspace, as the core makes one: open, named by its folder.
    if (name === 'project.add' && !(records.projects || []).some((p) => p.folder === args.folder)) {
      const added = () => {
        push({ t: 'change', rev: ++rev, sets: [{ c: 'projects', put: [{ id: args.id, rev, name: args.folder.split('/').pop(), folder: args.folder, kind: 'folder', color: '#7aa2f7', aliases: [], git: true, isolate: 'busy', open: true, available: true }] }] });
        return reply(id, args.id);
      };
      if (window.__projectFixture) return void window.__projectFixture(name, args).then(added,
        (e) => toCore({ t: 'reply', id, err: { code: 'failed', message: e instanceof Error ? e.message : String(e) } }));
      return added();
    }
    if (name === 'thought.capture' && (args.mode === 'note' || (records.keep && !args.project_id))) {
      rev++;
      push({ t: 'change', rev, sets: [{ c: 'thoughts', put: [{ id: args.id, rev, text: args.text, strokes: [], source: args.source || 'typed', mode: 'note', phase: 'captured', status: 'captured',
        reason: null, live: false, project_id: null, session_id: null, brief: args.text, route: null, placed: args.mode === 'note' ? 'kept' : 'kept_name', agent: null, model: null, workdir: null, hold_until: null, read: false, created: Date.now(), updated: Date.now() }] }] });
      return reply(id, null);
    }
    // `asks`: a thought left to the router is asked about, as the match on names asks when it is unsure: the thought,
    // then (`asks.ms` later, 300 by default) "Which project is this task for?" with the folders `asks.choices` names
    // ("Where should the agent work?" with none, where no project is known). Answered by a choice it starts there; by
    // Keep for later it is kept.
    // Keep or Discard: what `settles` holds for the thought is the core's refusal in its own words; else it settles,
    // as `kept` where `settles` says a discard found everything already in its branch.
    if (name === 'thought.settle') {
      const said = (records.settles || {})[args.id], t = (records.thoughts || []).find((x) => x.id === args.id);
      if (said && said !== 'kept') return toCore({ t: 'reply', id, err: { code: 'failed', message: said } });
      if (t) push({ t: 'change', rev: ++rev, sets: [{ c: 'thoughts', put: [{ ...t, rev, workdir: { ...t.workdir, changes: said ? 'kept' : 'discarded' } }] }] });
      return reply(id, null);
    }
    // What Tasktap knows of the person's projects (docs/projects-design.md): `offer` is what `projects.offer` finds;
    // a look added or switched on puts its row and then, one by one as a look fills in, the cards of `found`;
    // `projects.find` is the core's own answer (`FIND` below), or `finds` by its text where a picture wants one.
    // `offerHeld`: the answer waits until the check calls window.__fake.offer() (the first start, at a moment it chooses).
    if (name === 'projects.offer' && records.offerHeld) return void (window.__fake.offer = () => reply(id, records.offer || { agents: [], places: [] }));
    if (name === 'projects.offer') return void setTimeout(() => reply(id, records.offer || { agents: [], places: [] }), records.offerMs || 0);
    if (name === 'projects.look') return reply(id, { projects: (records.cards || []).filter((c) => !c.copy_of && !c.inside && !c.hidden).length, ms: 40 });
    const look = (row) => {
      // `lookLateMs`: the look's record comes this long after the core's answer to `look.add` (the core answers first).
      const late = records.lookLateMs || 0;
      setTimeout(() => push({ t: 'change', rev: ++rev, sets: [{ c: 'looks', put: [{ ...row, rev }] }] }), late);
      if (!row.on) return;
      const found = (records.found || []).filter((c) => !(records.cards || []).some((x) => x.id === c.id));
      found.forEach((c, i) => setTimeout(() => push({ t: 'change', rev: ++rev, sets: [{ c: 'cards', put: [{ ...c, rev, looks: [row.id] }] }] }), late + 90 * (i + 1)));
      // `lookEnds`: how a search in a folder ends instead (its `state` and `note`, as the core records them).
      const end = row.kind === 'folder' ? records.lookEnds : undefined;
      setTimeout(() => push({ t: 'change', rev: ++rev, sets: [{ c: 'looks', put: [{ ...row, rev, state: 'ready', found: found.length, looked: Date.now(), ...end }] }] }), late + 90 * (found.length + 1));
    };
    if (name === 'look.add') {
      const had = (records.looks || []).find((l) => (args.agent && l.agent === args.agent) || (args.folder && l.folder === args.folder));
      look({ ...(had || { id: args.id, kind: args.agent ? 'agent' : 'folder', agent: args.agent || null, folder: args.folder || null, state: 'new', found: 0, looked: null, note: null }), on: args.on ?? true });
      return reply(id, (had || args).id);
    }
    if (name === 'projects.find') {
      if ((records.finds || {})[args.text]) return reply(id, { found: records.finds[args.text].slice(0, args.limit || 3) });
      return reply(id, {found: []});
    }
    if (name === 'put' && (args.c === 'projects' || args.c === 'cards' || args.c === 'looks')) {
      const row = (records[args.c] || []).find((r) => r.id === args.id);
      if (!row) return toCore({ t: 'reply', id, err: { code: 'gone', message: `no row "${args.id}"` } });
      const next = { ...row, ...Object.fromEntries(Object.entries(args.patch).filter(([, v]) => v !== null && v !== undefined)), rev: ++rev };
      push({ t: 'change', rev, sets: [{ c: args.c, put: [next] }] });
      if (args.c === 'looks' && next.on && !row.on) look(next);
      // Where its agent works: the card's workspace follows, as in the core (records.rs `PutTarget::Cards`).
      const ws = args.c === 'cards' && args.patch.isolate && (records.projects || []).find((p) => p.id === row.project_id || p.folder === row.folder);
      if (ws) push({ t: 'change', rev: ++rev, sets: [{ c: 'projects', put: [{ ...ws, rev, isolate: args.patch.isolate }] }] });
      return reply(id, { rev });
    }
    if (name === 'delete' && (args.c === 'cards' || args.c === 'looks')) return push({ t: 'change', rev: ++rev, sets: [{ c: args.c, del: [args.id] }] }), reply(id, { rev });
    if (name === 'put' && args.c !== 'prefs') return reply(id, { rev: ++rev });
    if (name === 'sub') {
      const sets = (args.collections || []).map((c) => c === 'glance' ? { c, put: records.glance ? [records.glance] : [] } : { c, put: records[c] || [] });
      // `subMs`: the records come this long after the page asked (a core slow to answer at the first start).
      // `subRefuse`: the core will not give them (the page's records never come).
      const answer = () => (records.subRefuse ? refuse('failed', records.subRefuse) : (push({ t: 'change', rev, snap: true, sets }), reply(id, { rev })));
      return void (records.subMs ? setTimeout(answer, records.subMs) : answer());
    }
    // What runs in a terminal, as the core says when it is closed (`terminal.runs`): what `runs` holds for it, else
    // the rule in small: an agent's live session runs, a shell with none is idle, one not running has ended.
    // `terminal.stop` ends it a moment later; `project.close` closes the folder, its terminals stopped with `stop`.
    if (name === 'terminal.runs') {
      const t = (records.terminals || []).find((x) => x.id === args.id);
      if (!t) return refuse('gone', `no terminal ${args.id}`);
      if ((records.runs || {})[args.id]) return reply(id, records.runs[args.id]);
      const s = (records.sessions || []).filter((x) => x.terminal_id === t.id && x.state !== 'ended').at(-1);
      const names = { claude: 'Claude Code', codex: 'Codex' };
      if (t.state !== 'running') return reply(id, { state: 'ended', what: [], session: null });
      if (s) return reply(id, { state: 'running', what: [names[s.agent] || s.agent], session: s.id });
      return reply(id, t.kind === 'shell' ? { state: 'idle', what: [], session: null } : { state: 'running', what: [t.title], session: null });
    }
    const end = (t) => setTimeout(() => push({ t: 'change', rev: ++rev, sets: [{ c: 'terminals', put: [{ ...t, rev, state: 'exited', exit: null }] }] }), 50);
    if (name === 'terminal.stop') {
      const t = (records.terminals || []).find((x) => x.id === args.id);
      if (t && t.state === 'running') end(t);
      return reply(id, null);
    }
    if (name === 'project.close') {
      window.__fake.closed = [...(window.__fake.closed || []), args];
      const p = (records.projects || []).find((x) => x.id === args.id);
      if (p) push({ t: 'change', rev: ++rev, sets: [{ c: 'projects', put: [{ ...p, rev, open: false }] }] });
      if (args.stop) (records.terminals || []).filter((t) => t.project_id === args.id && t.state === 'running').forEach(end);
      return reply(id, null);
    }
    // A command of an agent that holds what Tasktap sets for its runs is refused in the core's sentence, and nothing is
    // stored.
    if (name === 'put' && args.c === 'prefs' && args.id === 'agent_commands' && startRefused(args.patch)) return toCore({ t: 'reply', id, err: { code: 'invalid', message: startRefused(args.patch) } });
    // A key the rule of a shortcut refuses is refused in the core's sentence, and nothing is stored.
    if (name === 'put' && args.c === 'prefs' && args.id === 'talk_key' && args.patch && refused(args.patch)) return toCore({ t: 'reply', id, err: { code: 'invalid', message: refused(args.patch) } });
    if (name === 'put' && args.c === 'prefs') {
      rev++;
      const row = { id: args.id, value: args.patch, rev };
      records.prefs = (records.prefs || []).filter((p) => p.id !== row.id).concat(row);
      push({ t: 'change', rev, sets: [{ c: 'prefs', put: [row] }] });
      return reply(id, { rev });
    }
    reply(id, null);
  };
  const frames = (bytes) => {
    for (let at = 0; at + 5 <= bytes.length;) {
      const len = new DataView(bytes.buffer, bytes.byteOffset + at, 4).getUint32(0, true);
      if (bytes[at + 4] === 0) {
        const f = JSON.parse(dec.decode(bytes.subarray(at + 5, at + 4 + len)));
        if (f.t === 'call') answer(f);
      } else {
        // A stream's bytes from the page: a recording. Its level follows every tenth of a second of samples.
        const h = heard[new DataView(bytes.buffer, bytes.byteOffset + at + 5, 4).getUint32(0, true)], data = bytes.slice(at + 9, at + 4 + len);
        if (h) {
          h.bytes.push(...data);
          const view = new DataView(data.buffer);
          for (let i = 0; i + 1 < data.length; i += 2) h.peak = Math.max(h.peak, Math.abs(view.getInt16(i, true)));
          if ((h.since += data.length) >= 3200) {
            const db = 20 * Math.log10(Math.max(1, h.peak) / 32768), d = (records.dictations || []).find((x) => x.id === h.id);
            if (d && d.phase === 'recording') push({ t: 'change', rev: ++rev, sets: [{ c: 'dictations', put: [{ ...d, rev, level: Math.round(Math.max(0, Math.min(100, ((db + 55) / 49) * 100))) }] }] });
            h.since = h.peak = 0;
          }
        }
      }
      at += 4 + len;
    }
  };
  // The host's rule for `host.open`, in small: a web address, or a path `files` says exists; what was opened is kept.
  const opened = [];
  // The keys a person records, as the host keeps them (host/src/keys.rs): each the scene's preference or this
  // system's own. A call changes one unless the rule refuses it, the scene says another app holds it (`taken`, by its
  // code), or another of Tasktap's keys has it already, in the core's sentence that names which. The capture key is
  // the one registered (`capture`: the system's own unless the scene says another, or none). A scene with
  // `takes: false` is a copy that takes no global key (a review build): it names none and refuses every one.
  const win = /Windows/.test(navigator.userAgent), takes = records.takes !== false;
  const usual = win ? { control: false, alt: true, shift: true, meta: false, code: 'Space' } : { control: true, alt: true, shift: false, meta: false, code: 'Space' };
  let capture = !takes ? null : records.capture === undefined ? ((records.prefs || []).find((p) => p.id === 'capture_key') || { value: usual }).value : records.capture;
  const OWN_KEYS = {
    question: { control: !win, alt: true, shift: win, meta: false, code: 'KeyJ' }, yes: { control: !win, alt: true, shift: win, meta: false, code: 'KeyY' },
    no: { control: !win, alt: true, shift: win, meta: false, code: 'KeyN' }, talk: { control: win, alt: !win, shift: false, meta: false, code: 'Space' },
  };
  const PREF = { capture: 'capture_key', question: 'question_key', yes: 'yes_key', no: 'no_key', talk: 'talk_key' };
  const DOES = { capture: 'to start a task', question: 'to go to an agent’s question', yes: 'to answer Yes', no: 'to answer No', talk: 'as the key to hold while you talk' };
  const stored = (w) => ((records.prefs || []).find((p) => p.id === PREF[w]) || {}).value;
  const keyOf = (w) => (w === 'capture' ? capture : w === 'talk' ? stored(w) || OWN_KEYS.talk : takes ? stored(w) || OWN_KEYS[w] : null);
  const same = (x, y) => !!x && !!y && ['control', 'alt', 'shift', 'meta', 'code'].every((k) => x[k] === y[k]);
  const answers = () => ({ question: keyOf('question'), yes: keyOf('yes'), no: keyOf('no'), takes });
  /** Why the commands that start Claude Code and Codex cannot be, as the core's `agents::judge` says it, in small: an
   *  argument after the last word that is the agent's program that Tasktap sets itself, alone or with its value. */
  const startRefused = (all) => {
    const sets = { claude: ['Claude Code', ['-p', '--print', '-c', '--continue', '-r', '--resume', '--session-id', '--settings', '--model', '--']], codex: ['Codex', ['-C', '--cd', 'e', 'exec', 'review', 'resume', '-m', '--model', '--']] };
    for (const { agent, command } of all) {
      const [name, flags] = sets[agent] ?? [agent, []], words = command.split(/\s+/), at = words.lastIndexOf(agent);
      const flag = at < 0 ? null : flags.find((f) => words.slice(at + 1).some((w) => w === f || (f.length > 2 && f.startsWith('--') && w.startsWith(`${f}=`))));
      if (flag) return `Tasktap sets ${flag} itself for ${name}: take ${flag} out of the command`;
    }
    return null;
  };
  /** Why `key` cannot be the key `which` beside Tasktap's own window, as the core's `own_key` says it. */
  const sys = win ? 'windows' : 'mac';
  const own = (which, key) => {
    const c = ownKeys.app.find((x) => same(x[sys], key));
    if (c) return `Tasktap uses ${c.says[sys]} for ${c.name}`;
    if (which === 'talk') {
      const f = ownKeys.field.find((x) => same(x[sys], key));
      return f && `A text field uses ${f.says[sys]} for ${f.name}`;
    }
    return null;
  };
  /** A key taken from other apps may not be the system's command modifier alone with one key (`every_app`). */
  const everyApp = (which, key) => {
    const alone = ['control', 'alt', 'shift', 'meta'].filter((m) => key[m]).length === 1;
    if (which !== 'talk' && alone && (win ? key.control : key.meta)) return win ? 'Other apps use Ctrl with a single key: hold Alt or Shift as well' : 'Other apps use ⌘ with a single key: hold Control or Option as well';
    return null;
  };
  /** Tries `key` as the key `which`, and stores it: the reply's sentence when refused. */
  const record = (which, given) => {
    if (which !== 'talk' && !takes) throw 'Tasktap Review takes no keys from other apps';
    const key = given || (which === 'capture' ? usual : OWN_KEYS[which]);
    const other = Object.keys(PREF).find((w) => w !== which && same(keyOf(w), key));
    const why = refused(key) || (given && own(which, key)) || (other && `Tasktap already uses that combination ${DOES[other]}`) || (given && everyApp(which, key))
      || ((records.taken || []).includes(key.code) && 'That key is taken by the system or another app');
    if (why) throw why;
    if (which === 'capture') capture = key;
    const id = PREF[which];
    rev++;
    records.prefs = (records.prefs || []).filter((p) => p.id !== id).concat(given ? [{ id, value: key, rev }] : []);
    push({ t: 'change', rev, sets: [{ c: 'prefs', ...(given ? { put: [{ id, value: key, rev }] } : { del: [id] }) }] });
    return key;
  };
  const hostValue = (name, a) => {
    if (records.faults?.[name]) throw records.faults[name];
    // The page's word that it has drawn, which shows the window: when, and what its status line said then.
    if (name === 'host.show') {
      window.__fake.shown = a;
      if (label === 'workspace' && a.at) window.__fake.emit({do:'focus', at:a.at});
      return null;
    }
    if (name === 'host.ready') return ((window.__fake.ready ??= { at: performance.now(), rail: document.querySelector('.rail-l')?.textContent ?? null }), null);
    // What the page asked of its window (host.window): kept in order; `out`, the workspaces that are out, as the records say.
    if (name === 'host.window') return ((window.__fake.windows ??= []).push(a), a.do === 'out' ? (records.out ?? []) : null);
    if (name === 'host.capture_key') return a.key === undefined ? { key: capture, takes } : { key: record('capture', a.key), takes };
    if (name === 'host.talk_key') return { key: a.key === undefined ? keyOf('talk') : record('talk', a.key) };
    if (name === 'host.answer_key') return (a.which && record(a.which, a.key), answers());
    // Opening at login, as the scene says the system has it (`login`; none: a host without the call). Every call is kept
    // (`logins`); a change is the system's at once, or, with `approve`, waits for the person to allow it.
    if (name === 'host.login') {
      window.__fake.logins.push(a);
      if (records.login && a.on !== undefined) {
        if (records.login.state === 'unavailable') throw 'macOS can open only a signed Tasktap app when you log in';
        records.login = { state: a.on ? (records.approve ? 'approve' : 'on') : 'off' };
      }
      return records.login ?? null;
    }
    // A preview's frame: where it loads a file from (`frames`, a server of the check's own), whether a local address
    // is answered (`listens`), or the host's refusal (`noframes`).
    if (name === 'host.frame') {
      if (records.noframes) throw records.noframes;
      return { base: records.frames || 'http://127.0.0.1:9/none', ...(a.listens ? { listens: records.listens !== false } : {}) };
    }
    // The system's folder panel: what was asked, in order, and the folder `pick` names (none: the person cancelled).
    if (name === 'host.pick') return (window.__fake.picked.push(a), records.pick ?? null);
    // Windows' tab and the updater, as a scene says them (none: a host without the call).
    if (name === 'host.voice_status') { records.voiceError = a.error ?? null; return null; }
    // What the page asked of the updater is kept (`updates`); the person's own check (`now`) finds what `checked` says.
    if (name === 'host.update') {
      window.__fake.updates.push(a);
      if (a.look && a.now && records.checked) records.update = records.checked;
      return records.update ?? null;
    }
    if (name !== 'host.open') return null;
    const real = /^https?:\/\/[^/\s]/i.test(a.target) ? a.target : (records.files || {})[a.target] || null;
    if (real && !a.probe) opened.push({ ...a, real });
    return real;
  };
  const emit = (payload, event = 'ui') => {
    for (const l of listeners.get(event) || []) callbacks.get(l.handler)?.({ event, id: l.id, payload });
  };
  // `close`: the core closes the stream of the dictation that records, as it does when another device cancels it.
  const close = () => {
    const s = Object.keys(heard).pop(), d = (records.dictations || [])[0];
    if (d) push({ t: 'change', rev: ++rev, sets: [{ c: 'dictations', del: [d.id] }] });
    toCore({ t: 'close', s: Number(s), why: 'gone' });
  };
  window.__fake = { emit, push, records, heard, calls, puts, sizes, close, opened, picked: [], updates: [], logins: [] };
  // The keyboard's layout, as the web view says it (keys.ts watchLayout): the records' (`layout`, what each key
  // prints by its place), else a US keyboard's, so that a picture is the same on every machine the checks run on.
  const US = Object.fromEntries([...'abcdefghijklmnopqrstuvwxyz'].map((c) => [`Key${c.toUpperCase()}`, c]).concat([...'0123456789'].map((d) => [`Digit${d}`, d]),
    [['Minus', '-'], ['Equal', '='], ['BracketLeft', '['], ['BracketRight', ']'], ['Backslash', '\\'], ['Semicolon', ';'], ['Quote', "'"], ['Backquote', '`'], ['Comma', ','], ['Period', '.'], ['Slash', '/']]));
  if (top === window) Object.defineProperty(navigator, 'keyboard', { configurable: true, value: { getLayoutMap: async () => new Map(Object.entries(records.layout || US)) } });
  window.__fake.speech = { acts: [], ended: [], fed: [], said(line) { callbacks.get(this.channel)?.({ index: this.n++, message: line }); } };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label }, currentWebview: { windowLabel: label, label } },
    transformCallback(cb) { const id = nextCb++; callbacks.set(id, cb); return id; },
    unregisterCallback(id) { callbacks.delete(id); },
    convertFileSrc: (p) => p,
    async invoke(cmd, args) {
      if (cmd === 'bridge_open') {
        channel = args.frames.id;
        // `holdWelcome`: the core has not answered yet (a first start held up, a slow machine) until the check calls
        // window.__fake.welcome(); `welcomeMs`: it answers that many milliseconds after the page connected.
        const hello = () => toCore({ t: 'welcome', v: records.protocolVersion ?? welcome.v, core: 'fake-core', build: 'harness', as: 'device', calls: welcome.calls });
        if (records.holdWelcome) window.__fake.welcome = hello;
        else setTimeout(hello, records.welcomeMs || 0);
        return null;
      }
      if (cmd === 'bridge_send') { frames(args instanceof Uint8Array ? args : new Uint8Array(args)); return null; }
      if (cmd === 'bridge_host') {
        const { id, name, args: a } = JSON.parse(args.frame);
        try {
          return JSON.stringify({ t: 'reply', id, ok: hostValue(name, a) });
        } catch (message) {
          return JSON.stringify({ t: 'reply', id, err: { code: 'unknown', message } });
        }
      }
      if (cmd === 'plugin:event|listen') {
        const id = nextEvent++;
        if (!listeners.has(args.event)) listeners.set(args.event, []);
        listeners.get(args.event).push({ handler: args.handler, id });
        return id;
      }
      if (cmd === 'plugin:event|unlisten') {
        const l = listeners.get(args.event);
        if (l) listeners.set(args.event, l.filter((x) => x.id !== args.eventId));
        return null;
      }
      if (cmd === 'plugin:window|is_focused') return true;
      if (cmd === 'plugin:app|version') {
        if (records.faults?.version) throw Error(records.faults.version);
        return '0.1.0';
      }
      // The host's speech on this machine, when the check has one (`records.speech`, its status): `said` is the
      // helper's line for the dictation it listens to, `fed` the samples it was given, `ended` how each ended.
      if (cmd.startsWith('speech_') && records.speech) {
        const sp = window.__fake.speech;
        if (cmd === 'speech_model') {
          if (args.act === 'install') Object.assign(records.speech, { model: 'fetching', error: null });
          if (args.act === 'stop') records.speech.model = 'none';
          if (args.act === 'remove') Object.assign(records.speech, { model: 'none', have: 0, error: null });
          sp.acts.push(args.act || 'status');
          return { ...records.speech };
        }
        if (cmd === 'speech_listen') {
          if (records.speech.refuses) throw records.speech.refuses;
          Object.assign(sp, { id: args.id, languages: args.languages, channel: args.heard.id, n: 0, fed: [] });
          return null;
        }
        if (cmd === 'speech_audio') { sp.fed.push(...(args instanceof Uint8Array ? args : new Uint8Array(args))); return null; }
        if (cmd === 'speech_end') { sp.ended.push({ id: args.id, cancel: args.cancel, bytes: sp.fed.length }); return null; }
      }
      return null;
    },
  };
})({"label":"workspace","records":{"thoughts":[{"id":"01a22182-09a0-7000-8000-00000000000d","rev":10,"text":"Fit the timer digits on phones.","strokes":[],"source":"typed","mode":"ask","phase":"working","status":"working","reason":null,"live":true,"project_id":"01a0520b-2fe0-7000-8000-000000000001","session_id":"01a22182-0d88-7000-8000-00000000000e","brief":"Fit the timer digits on phones.","route":null,"placed":"picked","agent":"claude","model":null,"workdir":null,"hold_until":null,"read":false,"created":1795858500000,"updated":1795858530000}],"projects":[{"id":"01a0520b-2fe0-7000-8000-000000000001","rev":1,"name":"cuegrid","folder":"/Users/example/projects/cuegrid","kind":"folder","color":"#7aa2f7","aliases":[],"git":true,"isolate":"busy","open":true,"available":true}],"sessions":[{"id":"01a22182-0d88-7000-8000-00000000000e","rev":10,"project_id":"01a0520b-2fe0-7000-8000-000000000001","agent":"claude","terminal_id":"01a22182-1170-7000-8000-00000000000f","adopted":false,"state":"working","thought_id":"01a22182-09a0-7000-8000-00000000000d","turn":1,"resume":null,"name":null,"named_at":null,"model":null,"cwd":"","exit":null,"error":null,"activity":["Read src/rehearsal/Timer.tsx","Checking the layout at 390 px"]}],"terminals":[{"id":"01a22182-1170-7000-8000-00000000000f","rev":10,"project_id":"01a0520b-2fe0-7000-8000-000000000001","kind":"agent","title":"Rehearsal timer","cwd":"","argv":["claude"],"cols":100,"rows":30,"state":"running","exit":null}],"questions":[{"id":"01a22185-b320-7000-8000-000000000008","rev":12,"thought_id":"01a22182-09a0-7000-8000-00000000000d","session_id":"01a22182-0d88-7000-8000-00000000000e","turn":1,"source":"agent","prompt":"Move the lap list below the timer on phones?","detail":null,"reply_via":"terminal","state":"open","answer":null,"kind":"choice","choices":["Move the list below","Keep the list beside the timer"]}],"results":[],"layouts":[],"prefs":[],"devices":[],"agents":[{"id":"claude","name":"Claude Code","program":"claude","supported":true,"own":false,"note":null,"checks":true,"options":[],"stale":false,"rev":5,"checked":1795858860000,"installed":true,"version":"2.1.326","signed_in":true,"identity":"person@example.com","events":true,"resume":true,"permissions":"core","questions":"core","passes":{"effort":true,"model_named":false,"effort_named":false}},{"id":"codex","name":"Codex","program":"codex","supported":true,"own":false,"note":null,"checks":true,"options":[],"stale":false,"rev":5,"checked":1795858860000,"installed":true,"version":"0.169.0","signed_in":true,"identity":"person@example.com","events":true,"resume":true,"permissions":"core","questions":"core","passes":{"effort":true,"model_named":false,"effort_named":false}}],"glance":{"rev":44,"working":1,"needs_you":0,"done":0,"failed":0,"question":"01a22185-b320-7000-8000-000000000008","retiring":false,"usage":0},"files":{"src/rehearsal/Timer.tsx":"/Users/example/projects/cuegrid/src/rehearsal/Timer.tsx","src/rehearsal/timer.css":"/Users/example/projects/cuegrid/src/rehearsal/timer.css","notes/rehearsal-05.md":"/Users/example/projects/cuegrid/notes/rehearsal-05.md","src/export/pdf.ts":"/Users/example/projects/cuegrid/src/export/pdf.ts","src/menu.ts":"/Users/example/projects/cuegrid/src/menu.ts"},"screens":{"01a22182-1170-7000-8000-00000000000f":"> Fit the timer digits on phones.\r\n  Checking the layout at 390 px\r\n\u001b[1mMove the lap list below the timer on phones?\u001b[0m\r\n\u001b[36m❯ 1. \u001b[0mMove the list below\r\n  2. Keep the list beside the timer"},"diffs":{"01a22159-c120-7000-8000-00000000001d":{"files":[{"path":"src/export/pdf.ts","change":"added","insertions":118,"deletions":0},{"path":"src/menu.ts","change":"modified","insertions":9,"deletions":1},{"path":"src/export/pdf.test.ts","change":"added","insertions":52,"deletions":0},{"path":"package.json","change":"modified","insertions":1,"deletions":0}],"text":"diff --git a/src/menu.ts b/src/menu.ts\nindex 3b1f2c4..9a0e771 100644\n--- a/src/menu.ts\n+++ b/src/menu.ts\n@@ -12,9 +12,17 @@ export function fileMenu(app: App): MenuItem[] {\n   return [\n     { id: 'open', label: 'Open…', key: 'CmdOrCtrl+O', run: () => app.open() },\n     { id: 'save', label: 'Save', key: 'CmdOrCtrl+S', run: () => app.save() },\n-    { id: 'print', label: 'Print…', key: 'CmdOrCtrl+P', run: () => app.print() },\n+    { id: 'print', label: 'Print…', key: 'CmdOrCtrl+P', run: () => app.print() },\n+    {\n+      id: 'export-pdf',\n+      label: 'Export as PDF…',\n+      key: 'CmdOrCtrl+E',\n+      run: () => exportPdf(app.sheet(), { perPage: 28, byScene: true }),\n+    },\n   ];\n }\ndiff --git a/package.json b/package.json\nindex 77c0e12..a91b3f0 100644\n--- a/package.json\n+++ b/package.json\n@@ -18,6 +18,7 @@\n   \"dependencies\": {\n     \"preact\": \"^11.2.0\",\n+    \"pdf-lib\": \"^1.17.1\",\n     \"zod\": \"^3.25.0\"\n   }"}},"ids":{"projects":{"cuegrid":"01a0520b-2fe0-7000-8000-000000000001","fieldnotes":"01a0858a-c7e0-7000-8000-000000000002","ledger":"01a0b90a-5fe0-7000-8000-000000000003","scratch":"01a023b1-f3e0-7000-8000-000000000004"},"export":{"thought":"01a2217f-4a80-7000-8000-000000000005","session":"01a2217f-4e68-7000-8000-000000000006","terminal":"01a2217f-5250-7000-8000-000000000007"},"v1":{"thought":"01a2217c-8b60-7000-8000-000000000009","session":"01a2217c-8f48-7000-8000-00000000000a","terminal":"01a2217c-9330-7000-8000-00000000000b"},"timer":{"thought":"01a22182-09a0-7000-8000-00000000000d","session":"01a22182-0d88-7000-8000-00000000000e","terminal":"01a22182-1170-7000-8000-00000000000f"},"search":{"thought":"01a22184-c8c0-7000-8000-000000000010","session":"01a22184-cca8-7000-8000-000000000011","terminal":"01a22184-d090-7000-8000-000000000012"},"csv":{"thought":"01a2217d-75c0-7000-8000-000000000013","session":"01a2217d-79a8-7000-8000-000000000014","terminal":"01a2217d-7d90-7000-8000-000000000015"},"backup":{"thought":"01a22174-4e00-7000-8000-000000000016","session":"01a22174-51e8-7000-8000-000000000017","terminal":"01a22174-55d0-7000-8000-000000000018"},"trust":{"thought":"01a22186-9d80-7000-8000-000000000019","session":"01a22186-a168-7000-8000-00000000001a","terminal":"01a22186-a550-7000-8000-00000000001b"},"pdf":{"thought":"01a22159-c120-7000-8000-00000000001d","session":"01a22159-c508-7000-8000-00000000001e","terminal":"01a22159-c8f0-7000-8000-00000000001f"},"vite":{"thought":"01a220fe-33a0-7000-8000-000000000021","session":"01a220fe-3788-7000-8000-000000000022","terminal":"01a220fe-3b70-7000-8000-000000000023"},"sync":{"thought":"01a220d0-6ce0-7000-8000-000000000025","session":"01a220d0-70c8-7000-8000-000000000026","terminal":"01a220d0-74b0-7000-8000-000000000027"},"rate":{"thought":"01a2173a-cfe0-7000-8000-000000000029","session":"01a2173a-d3c8-7000-8000-00000000002a","terminal":"01a2173a-d7b0-7000-8000-00000000002b"},"beat":{"thought":"01a21703-e160-7000-8000-00000000002d","session":"01a21703-e548-7000-8000-00000000002e","terminal":"01a21703-e930-7000-8000-00000000002f"},"fonts":{"thought":"01a21214-73e0-7000-8000-000000000031","session":"01a21214-77c8-7000-8000-000000000032","terminal":"01a21214-7bb0-7000-8000-000000000033"},"zsh":{"terminal":"01a220d0-9fa8-7000-8000-000000000037"},"devsrv":{"terminal":"01a220d0-a390-7000-8000-000000000038"}},"dictations":[],"projectPlan":{"project_id":"01a0520b-2fe0-7000-8000-000000000001","rev":1,"items":[{"agreement":"unagreed","element":{"key":"purpose","name":"Purpose","text":"Keep every performer on the same cue.","body":{"kind":"purpose"},"pictures":[],"author":{"kind":"person"}}},{"agreement":"agreed","element":{"key":"part/timer","name":"Rehearsal timer","text":"Keep the remaining time visible.","body":{"kind":"part"},"pictures":[{"file":"timer.svg","sentence":"The rehearsal timer shows the remaining time."}],"author":{"kind":"agent","agent":"claude"}}},{"agreement":"unagreed","element":{"key":"package/timer","name":"Build the rehearsal timer","text":"Read the remaining time from the stage.","body":{"kind":"package","part":"part/timer","package":{"state":"ready","not_handling":["Changing the order of cues."],"cleared_first":["The conductor starts the timer."],"pieces_to_reuse":["The existing cue clock."],"depends_on":[]}},"pictures":[],"author":{"kind":"agent","agent":"claude"}}},{"agreement":"unagreed","element":{"key":"look/timer","name":"Timer face","text":"The digits keep their width.","body":{"kind":"look","at":"part/timer","tokens":null},"pictures":[],"author":{"kind":"agent","agent":"codex"}}},{"agreement":"unagreed","element":{"key":"flow/timer/0","name":"Cue 1","text":"Advance to the next cue.","body":{"kind":"step","part":"part/timer"},"pictures":[],"author":{"kind":"person"}}},{"agreement":"unagreed","element":{"key":"flow/timer/1","name":"Cue 2","text":"Advance to the next cue.","body":{"kind":"step","part":"part/timer"},"pictures":[],"author":{"kind":"agent","agent":"codex"}}},{"agreement":"unagreed","element":{"key":"flow/timer/2","name":"Cue 3","text":"Advance to the next cue.","body":{"kind":"step","part":"part/timer"},"pictures":[],"author":{"kind":"agent","agent":"claude"}}},{"agreement":"unagreed","element":{"key":"part/list","name":"Cue sheet","text":"Keep the cues in performance order.","body":{"kind":"part"},"pictures":[],"author":{"kind":"person"}}},{"agreement":"unagreed","element":{"key":"vision/for-whom","name":"For whom","text":"The stage manager and the performers.","body":{"kind":"vision"},"pictures":[],"author":{"kind":"agent","agent":"claude"}}},{"agreement":"unagreed","element":{"key":"vision/done-when","name":"Done when","text":"Every stand shows the same cue when the conductor advances.","body":{"kind":"vision"},"pictures":[],"author":{"kind":"agent","agent":"claude"}}},{"agreement":"unagreed","element":{"key":"vision/left-out","name":"Left out","text":"Ticket sales and seating plans.","body":{"kind":"vision"},"pictures":[],"author":{"kind":"agent","agent":"claude"}}}],"board":[{"key":"purpose","x":0,"y":0,"part":null,"pin":null},{"key":"part/timer","x":490,"y":0,"part":null,"pin":null},{"key":"part/list","x":490,"y":360,"part":null,"pin":null},{"key":"pin/cue-link","x":0,"y":220,"part":"part/timer","pin":{"says":"https://example.org/cues","agent":null,"body":{"kind":"note","words":"https://example.org/cues"}}}],"unseen":[{"at":"flow/timer/1","record":"record-new-step"},{"at":"look/timer","record":"record-new-look"},{"at":"vision/done-when","record":"record-new-vision"},{"at":"part/list","record":"record-new-part"}],"next":null,"record_version":"1","challenges":[{"part":"part/timer","at":"part/timer","id":"01a217ba-1200-7000-8000-000000000000","run":"01a04d64-1600-7000-8000-000000000001","agent":"codex","kind":"assumption","words":"The timer can ring while the window is closed.","detail":"The bell is scheduled in ui/src/workspace/rehearsal/clock-service.ts:130 and the window listens in ui/src/workspace/rehearsal/bell-listener-with-a-long-name.tsx:42.\nClosing the window stops the listener.\nhttps://example.test/rehearsals/bell/schedule?cue=final&window=closed\nThe scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. The scheduler keeps no state of its own. ","resolution":{"state":"open"},"resolved_by":null},{"part":"part/timer","at":"part/timer","id":"01a217ba-1200-7000-8000-000000000001","run":"01a04d64-1600-7000-8000-000000000001","agent":"codex","kind":"gap","words":"Stopping a rehearsal has no saved state.","resolution":{"state":"open"},"resolved_by":null},{"part":"part/timer","at":"part/timer","id":"01a217ba-1200-7000-8000-000000000002","run":"01a04d64-1600-7000-8000-000000000001","agent":"codex","kind":"contradiction","words":"The flow and the clock show different start times.","resolution":{"state":"answered","words":"The conductor gives the final cue."},"resolved_by":{"kind":"agent","agent":"claude"}},{"part":"part/timer","at":"part/timer","id":"01a217ba-1200-7000-8000-000000000003","run":"01a04d64-1600-7000-8000-000000000001","agent":"codex","kind":"unclear","words":"Which cue ends the rehearsal?","resolution":{"state":"answered","words":"The conductor gives the final cue."},"resolved_by":{"kind":"agent","agent":"claude"}}],"activity":{"unread":{"flow/timer/1":[{"session":"01a21cd8-3488-7000-8000-000000000006","agent":"claude"}],"vision/done-when":[{"session":"01a21cd8-3488-7000-8000-000000000006","agent":"claude"}]},"unplaced":{"src/rehearsal/clock.ts":[{"session":"01a21cd8-3488-7000-8000-000000000006","agent":"claude"}]},"different":[]},"canvases":[{"part":"part/timer","groups":["Flow","Mocks"],"boards":[{"key":"flow/timer","kind":"flow","name":"Flow","group":"Flow","drawing":{"nodes":[{"key":"flow/timer/0","name":"Cue 1","says":"Advance to the next cue.","role":"entry"},{"key":"flow/timer/1","name":"Cue 2","says":"Advance to the next cue.","role":"entry"},{"key":"flow/timer/2","name":"Cue 3","says":"Advance to the next cue.","role":"entry"}],"edges":[{"from":"flow/timer/0","to":"flow/timer/1","kind":"next","says":""},{"from":"flow/timer/1","to":"flow/timer/2","kind":"next","says":""}]}},{"key":"picture/timer.svg","kind":"mock","name":"The rehearsal timer shows the remaining time.","group":"Mocks"}]}]},"stages":{"01a0520b-2fe0-7000-8000-000000000001":{"parts":{"part/timer":{"sketched":true,"drawn":true,"agreed":true,"tested":false,"open_challenges":2,"building":true,"built":false,"changed":1795694400000},"part/list":{"sketched":true,"drawn":false,"agreed":true,"tested":false,"open_challenges":0,"building":false,"built":false,"changed":1795780800000}},"current":"plan","vision_lines_written":4,"total_parts":2,"tested_parts":0,"built_parts":0,"building_packages":0,"returned_packages":0,"next":null}},"reads":{"/Users/example/projects/cuegrid/timer.svg":{"kind":"svg","text":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 360 120\"><rect width=\"360\" height=\"120\" fill=\"#111113\"/><g fill=\"#f2f2f3\" font-family=\"system-ui\"><text x=\"22\" y=\"38\" font-size=\"14\">Rehearsal timer</text><text x=\"20\" y=\"93\" font-size=\"48\">04:32</text></g></svg>"}}},"welcome":{"v":1,"calls":["project.live","project.view","challenge.read","package.activity","package.read_result","package.review","picture.review","picture.draw","picture.pad","plan.record","plan.read","plan.start","settings.project","registry.read","registry.map","registry.watch","registry.show","settings.models","models.agents","helper.draft","helper.part","helper.review","helper.picture","helper.result","sub","put","capture","thought.stop","question.answer","terminal.open","thought.changes","thought.settle","history","route.guess","route.preview","placings.count","placings.clear","chatgpt.sign_in","chatgpt.sign_out","own_model.set","own_model.remove","own_model.list","plan.write","plan.board_write","plan.seen","plan.take_back","plan.mark","plan.write_draft","plan.facts","picture.write","picture.present","registry.write_review","challenge.change","package.launch","package.read_result","package.revert_turn","agents.usage","project.startup","settings.sentences"]},"terms":{"behaviour":{"sentences":[{"enabled":true,"text":"When you leave the plan, say so in your result, not in a comment or a new document."},{"enabled":true,"text":"Apply each correction only to the subject the person named."},{"enabled":true,"text":"Bring a screenshot or recording of what you built."},{"enabled":true,"text":"Do not invent a rule or a fallback. Say in your terminal what is missing, and carry on with what is clear."},{"enabled":false,"text":"Write no comment that explains or justifies a change. The reason goes in your result."}]},"route":{"instructions":"","sends":["the task in your words, and the project or session open in Tasktap's window","up to 8 likely projects, each with its names, one line about the project, 5 earlier tasks, which include requests you gave an agent outside Tasktap, and the folder names at the project's top","the sessions in those projects, each with its name, first and last request, its agent, the agent's state, how long ago it last ran and the start of the agent's last answer","your 3 most recent tasks in those sessions and how each ended","a text that looks like a key, a token or a password is left out, also from the task","While you write or speak a task, the words so far are sent to find the target before you send the task."],"cuts":"How much of each text is sent at most: a name 100 characters, a line about a project 160, an earlier task 80, a request 180, an agent's last answer 160, a recent task 320 and how it ended 160.","terms":5,"tools":[{"agent":"chatgpt","model":"gpt-6.2-sol","pays":"plan","ms":4000},{"agent":"claude","model":"haiku","pays":"plan","ms":3700},{"agent":"codex","model":"gpt-6-luna","pays":"plan","ms":4700},{"agent":"agy","model":"gemini-3.8-flash-low","pays":"plan","ms":5600}]},"speech":{"sent":["The recording: what the microphone heard from the start of a dictation to its end, at most 5 minutes, as 16 kHz mono audio","The name of the model","The languages you set as a hint, when you set any","Your key for that server, when one is stored"],"path":"/v1/audio/transcriptions","seconds":300}},"keys":{"app":[{"id":"new-task","key":"⌘N","mac":{"alt":false,"code":"KeyN","control":false,"meta":true,"shift":false},"menu":true,"name":"New task","says":{"mac":"⌘N","windows":"Ctrl+Shift+N"},"windows":{"alt":false,"code":"KeyN","control":true,"meta":false,"shift":true}},{"id":"new-terminal","key":"⌘T","mac":{"alt":false,"code":"KeyT","control":false,"meta":true,"shift":false},"menu":true,"name":"New terminal","says":{"mac":"⌘T","windows":"Ctrl+Shift+T"},"windows":{"alt":false,"code":"KeyT","control":true,"meta":false,"shift":true}},{"id":"open-workspace","key":"⌘O","mac":{"alt":false,"code":"KeyO","control":false,"meta":true,"shift":false},"menu":true,"name":"New project","says":{"mac":"⌘O","windows":"Ctrl+Shift+O"},"windows":{"alt":false,"code":"KeyO","control":true,"meta":false,"shift":true}},{"id":"pop-out","key":"⇧⌘N","mac":{"alt":false,"code":"KeyN","control":false,"meta":true,"shift":true},"menu":true,"name":"Open project in new window","says":{"mac":"⇧⌘N","windows":"Ctrl+Shift+M"},"windows":{"alt":false,"code":"KeyM","control":true,"meta":false,"shift":true}},{"id":"close-tab","key":"⌘W","mac":{"alt":false,"code":"KeyW","control":false,"meta":true,"shift":false},"menu":true,"name":"Close tab","says":{"mac":"⌘W","windows":"Ctrl+Shift+W"},"windows":{"alt":false,"code":"KeyW","control":true,"meta":false,"shift":true}},{"id":"find","key":"⌘F","mac":{"alt":false,"code":"KeyF","control":false,"meta":true,"shift":false},"menu":true,"name":"Find in terminal","says":{"mac":"⌘F","windows":"Ctrl+Shift+F"},"windows":{"alt":false,"code":"KeyF","control":true,"meta":false,"shift":true}},{"id":"sidebar","key":"⌃⌘S","mac":{"alt":false,"code":"KeyS","control":true,"meta":true,"shift":false},"menu":true,"name":"Show or hide sidebar","says":{"mac":"⌃⌘S","windows":"Ctrl+Shift+S"},"windows":{"alt":false,"code":"KeyS","control":true,"meta":false,"shift":true}},{"id":"split-right","key":"⌘D","mac":{"alt":false,"code":"KeyD","control":false,"meta":true,"shift":false},"menu":true,"name":"Split right","says":{"mac":"⌘D","windows":"Ctrl+Shift+D"},"windows":{"alt":false,"code":"KeyD","control":true,"meta":false,"shift":true}},{"id":"split-down","key":"⇧⌘D","mac":{"alt":false,"code":"KeyD","control":false,"meta":true,"shift":true},"menu":true,"name":"Split down","says":{"mac":"⇧⌘D","windows":"Ctrl+Shift+E"},"windows":{"alt":false,"code":"KeyE","control":true,"meta":false,"shift":true}},{"id":"project-tab","key":"⌘U","mac":{"alt":false,"code":"KeyU","control":false,"meta":true,"shift":false},"menu":true,"name":"Switch between Project and terminal","says":{"mac":"⌘U","windows":"Ctrl+Shift+U"},"windows":{"alt":false,"code":"KeyU","control":true,"meta":false,"shift":true}},{"id":"open-beside","key":"⇧⌘U","mac":{"alt":false,"code":"KeyU","control":false,"meta":true,"shift":true},"menu":true,"name":"Open the plan beside the terminal","says":{"mac":"⇧⌘U","windows":"Ctrl+Shift+Y"},"windows":{"alt":false,"code":"KeyY","control":true,"meta":false,"shift":true}},{"id":"preview","key":"⌘P","mac":{"alt":false,"code":"KeyP","control":false,"meta":true,"shift":false},"menu":true,"name":"Switch between terminal and preview","says":{"mac":"⌘P","windows":"Ctrl+Shift+P"},"windows":{"alt":false,"code":"KeyP","control":true,"meta":false,"shift":true}},{"id":"reload-preview","key":"⌘R","mac":{"alt":false,"code":"KeyR","control":false,"meta":true,"shift":false},"menu":true,"name":"Reload preview","says":{"mac":"⌘R","windows":"Ctrl+Shift+R"},"windows":{"alt":false,"code":"KeyR","control":true,"meta":false,"shift":true}},{"id":"bigger","key":"⌘=","mac":{"alt":false,"code":"Equal","control":false,"meta":true,"shift":false},"menu":true,"name":"Increase terminal text size","says":{"mac":"⌘=","windows":"Ctrl+="},"windows":{"alt":false,"code":"Equal","control":true,"meta":false,"shift":false}},{"id":"smaller","key":"⌘-","mac":{"alt":false,"code":"Minus","control":false,"meta":true,"shift":false},"menu":true,"name":"Decrease terminal text size","says":{"mac":"⌘-","windows":"Ctrl+-"},"windows":{"alt":false,"code":"Minus","control":true,"meta":false,"shift":false}},{"id":"reset","key":"⌘0","mac":{"alt":false,"code":"Digit0","control":false,"meta":true,"shift":false},"menu":true,"name":"Reset terminal text size","says":{"mac":"⌘0","windows":"Ctrl+0"},"windows":{"alt":false,"code":"Digit0","control":true,"meta":false,"shift":false}},{"id":"settings","key":"⌘,","mac":{"alt":false,"code":"Comma","control":false,"meta":true,"shift":false},"menu":true,"name":"Settings","says":{"mac":"⌘,","windows":"Ctrl+,"},"windows":{"alt":false,"code":"Comma","control":true,"meta":false,"shift":false}},{"id":"session","key":"⌘I","mac":{"alt":false,"code":"KeyI","control":false,"meta":true,"shift":false},"menu":true,"name":"Session details","says":{"mac":"⌘I","windows":"Ctrl+Shift+I"},"windows":{"alt":false,"code":"KeyI","control":true,"meta":false,"shift":true}},{"id":"section-thoughts","key":"⌘1","mac":{"alt":false,"code":"Digit1","control":false,"meta":true,"shift":false},"menu":false,"name":"Tasks in Settings","says":{"mac":"⌘1","windows":"Ctrl+1"},"windows":{"alt":false,"code":"Digit1","control":true,"meta":false,"shift":false}},{"id":"section-agents","key":"⌘2","mac":{"alt":false,"code":"Digit2","control":false,"meta":true,"shift":false},"menu":false,"name":"Agents in Settings","says":{"mac":"⌘2","windows":"Ctrl+2"},"windows":{"alt":false,"code":"Digit2","control":true,"meta":false,"shift":false}},{"id":"section-behaviour","key":"⌘3","mac":{"alt":false,"code":"Digit3","control":false,"meta":true,"shift":false},"menu":false,"name":"Behaviour in Settings","says":{"mac":"⌘3","windows":"Ctrl+3"},"windows":{"alt":false,"code":"Digit3","control":true,"meta":false,"shift":false}},{"id":"section-models","key":"⌘4","mac":{"alt":false,"code":"Digit4","control":false,"meta":true,"shift":false},"menu":false,"name":"Models in Settings","says":{"mac":"⌘4","windows":"Ctrl+4"},"windows":{"alt":false,"code":"Digit4","control":true,"meta":false,"shift":false}},{"id":"section-projects","key":"⌘5","mac":{"alt":false,"code":"Digit5","control":false,"meta":true,"shift":false},"menu":false,"name":"Projects in Settings","says":{"mac":"⌘5","windows":"Ctrl+5"},"windows":{"alt":false,"code":"Digit5","control":true,"meta":false,"shift":false}},{"id":"section-voice","key":"⌘6","mac":{"alt":false,"code":"Digit6","control":false,"meta":true,"shift":false},"menu":false,"name":"Voice in Settings","says":{"mac":"⌘6","windows":"Ctrl+6"},"windows":{"alt":false,"code":"Digit6","control":true,"meta":false,"shift":false}},{"id":"section-appearance","key":"⌘7","mac":{"alt":false,"code":"Digit7","control":false,"meta":true,"shift":false},"menu":false,"name":"Appearance in Settings","says":{"mac":"⌘7","windows":"Ctrl+7"},"windows":{"alt":false,"code":"Digit7","control":true,"meta":false,"shift":false}},{"id":"section-terminal","key":"⌘8","mac":{"alt":false,"code":"Digit8","control":false,"meta":true,"shift":false},"menu":false,"name":"Terminal in Settings","says":{"mac":"⌘8","windows":"Ctrl+8"},"windows":{"alt":false,"code":"Digit8","control":true,"meta":false,"shift":false}},{"id":"section-about","key":"⌘9","mac":{"alt":false,"code":"Digit9","control":false,"meta":true,"shift":false},"menu":false,"name":"About in Settings","says":{"mac":"⌘9","windows":"Ctrl+9"},"windows":{"alt":false,"code":"Digit9","control":true,"meta":false,"shift":false}},{"id":"agents","key":"⌘J","mac":{"alt":false,"code":"KeyJ","control":false,"meta":true,"shift":false},"menu":false,"name":"Choose agent","says":{"mac":"⌘J","windows":"Ctrl+Shift+J"},"windows":{"alt":false,"code":"KeyJ","control":true,"meta":false,"shift":true}},{"id":"places","key":"⌘K","mac":{"alt":false,"code":"KeyK","control":false,"meta":true,"shift":false},"menu":false,"name":"Choose destination","says":{"mac":"⌘K","windows":"Ctrl+Shift+K"},"windows":{"alt":false,"code":"KeyK","control":true,"meta":false,"shift":true}},{"id":"weights","key":"⌘L","mac":{"alt":false,"code":"KeyL","control":false,"meta":true,"shift":false},"menu":false,"name":"Choose task weight","says":{"mac":"⌘L","windows":"Ctrl+Shift+L"},"windows":{"alt":false,"code":"KeyL","control":true,"meta":false,"shift":true}},{"id":"undo","key":"⌘Z","mac":{"alt":false,"code":"KeyZ","control":false,"meta":true,"shift":false},"menu":false,"name":"Undo","says":{"mac":"⌘Z","windows":"Ctrl+Z"},"windows":{"alt":false,"code":"KeyZ","control":true,"meta":false,"shift":false}},{"id":"copy","key":"⌘C","mac":{"alt":false,"code":"KeyC","control":false,"meta":true,"shift":false},"menu":false,"name":"Copy","says":{"mac":"⌘C","windows":"Ctrl+Shift+C"},"windows":{"alt":false,"code":"KeyC","control":true,"meta":false,"shift":true}},{"id":"paste","key":"⌘V","mac":{"alt":false,"code":"KeyV","control":false,"meta":true,"shift":false},"menu":false,"name":"Paste","says":{"mac":"⌘V","windows":"Ctrl+Shift+V"},"windows":{"alt":false,"code":"KeyV","control":true,"meta":false,"shift":true}},{"id":"stop","key":"⌘⌫","mac":{"alt":false,"code":"Backspace","control":false,"meta":true,"shift":false},"menu":false,"name":"Stop session","says":{"mac":"⌘⌫","windows":"Ctrl+Backspace"},"windows":{"alt":false,"code":"Backspace","control":true,"meta":false,"shift":false}},{"id":"end","key":"⌘↓","mac":{"alt":false,"code":"ArrowDown","control":false,"meta":true,"shift":false},"menu":false,"name":"Go to end of terminal","says":{"mac":"⌘↓","windows":"Ctrl+End"},"windows":{"alt":false,"code":"End","control":true,"meta":false,"shift":false}}],"field":[{"mac":{"alt":false,"code":"KeyA","control":false,"meta":true,"shift":false},"name":"Select all","says":{"mac":"⌘A","windows":"Ctrl+A"},"windows":{"alt":false,"code":"KeyA","control":true,"meta":false,"shift":false}},{"mac":{"alt":false,"code":"KeyX","control":false,"meta":true,"shift":false},"name":"Cut","says":{"mac":"⌘X","windows":"Ctrl+X"},"windows":{"alt":false,"code":"KeyX","control":true,"meta":false,"shift":false}},{"mac":{"alt":false,"code":"KeyC","control":false,"meta":true,"shift":false},"name":"Copy","says":{"mac":"⌘C","windows":"Ctrl+C"},"windows":{"alt":false,"code":"KeyC","control":true,"meta":false,"shift":false}},{"mac":{"alt":false,"code":"KeyV","control":false,"meta":true,"shift":false},"name":"Paste","says":{"mac":"⌘V","windows":"Ctrl+V"},"windows":{"alt":false,"code":"KeyV","control":true,"meta":false,"shift":false}},{"mac":{"alt":false,"code":"KeyZ","control":false,"meta":true,"shift":false},"name":"Undo","says":{"mac":"⌘Z","windows":"Ctrl+Z"},"windows":{"alt":false,"code":"KeyZ","control":true,"meta":false,"shift":false}},{"mac":{"alt":false,"code":"KeyZ","control":false,"meta":true,"shift":true},"name":"Redo","says":{"mac":"⇧⌘Z","windows":"Ctrl+Y"},"windows":{"alt":false,"code":"KeyY","control":true,"meta":false,"shift":false}},{"mac":{"alt":false,"code":"ArrowLeft","control":false,"meta":true,"shift":false},"name":"the start of a line","says":{"mac":"⌘←","windows":"Ctrl+←"},"windows":{"alt":false,"code":"ArrowLeft","control":true,"meta":false,"shift":false}},{"mac":{"alt":false,"code":"ArrowRight","control":false,"meta":true,"shift":false},"name":"the end of a line","says":{"mac":"⌘→","windows":"Ctrl+→"},"windows":{"alt":false,"code":"ArrowRight","control":true,"meta":false,"shift":false}},{"mac":{"alt":true,"code":"ArrowLeft","control":false,"meta":false,"shift":false},"name":"the word before","says":{"mac":"⌥←","windows":"Ctrl+Shift+←"},"windows":{"alt":false,"code":"ArrowLeft","control":true,"meta":false,"shift":true}},{"mac":{"alt":true,"code":"ArrowRight","control":false,"meta":false,"shift":false},"name":"the word after","says":{"mac":"⌥→","windows":"Ctrl+Shift+→"},"windows":{"alt":false,"code":"ArrowRight","control":true,"meta":false,"shift":true}},{"mac":{"alt":true,"code":"Backspace","control":false,"meta":false,"shift":false},"name":"deleting a word","says":{"mac":"⌥⌫","windows":"Ctrl+Backspace"},"windows":{"alt":false,"code":"Backspace","control":true,"meta":false,"shift":false}},{"mac":{"alt":false,"code":"ArrowUp","control":false,"meta":true,"shift":false},"name":"the start of the text","says":{"mac":"⌘↑","windows":"Ctrl+Home"},"windows":{"alt":false,"code":"Home","control":true,"meta":false,"shift":false}},{"mac":{"alt":false,"code":"ArrowDown","control":false,"meta":true,"shift":false},"name":"the end of the text","says":{"mac":"⌘↓","windows":"Ctrl+End"},"windows":{"alt":false,"code":"End","control":true,"meta":false,"shift":false}}]}});