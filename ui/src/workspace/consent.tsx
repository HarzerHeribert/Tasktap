import { Failed, Loading } from '../signs/index.tsx';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { type Local, local, model, watch } from '../speech/local.ts';
import { call, fail, loadTerms, open, page, serves, pref, redraw, terms } from './model.ts';
import { Choice, MenuChip, Row } from './form.tsx';

import { type Act, Frame } from './sheets.tsx';
import { HERE, KEYS_KEPT } from '../system.ts';

const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

// ——— Placing thoughts ———

/** A time as the person's clock shows it. */
export const signInWithChatGPT = () => {
  if (signing) return;
  signing = true;
  void call('chatgpt.sign_in', {}).then((target) => call('host.open', { target })).catch(fail).finally(() => (signing = false));
};
const signOut = () => void call('chatgpt.sign_out', {}).catch(fail);
/** A sign-in with ChatGPT asked for and not answered yet. */
let signing = false;

export function SignIn() {
  const c=pref('chatgpt');
  return <>{c?.state==='signed_in' ? <><span class="v">{c.name??'Signed in'}</span><button type="button" class="btn" onClick={signOut}>Sign out</button></> :
    c?.state==='waiting' ? <button type="button" class="btn" onClick={signOut}>Cancel sign-in</button> :
      <><button type="button" class="btn" onClick={signInWithChatGPT}>Sign in with ChatGPT</button>{c?.error && <Failed as="span" class="v">{c.error}</Failed>}</>}</>;
}
// ——— The own model ———

/** Ollama's usual address on this machine, where a server is looked for without being told. */
export const OLLAMA = 'http://127.0.0.1:11434/v1';
/** The three fields while they are open, what the server at the address lists of models (none while it has not
 *  answered: then the model is typed), the models of a server found on this machine, and why the last try failed. */
const own = { open: false, address: '', model: '', key: '', models: null as string[] | null, found: null as string[] | null, err: '' };
const trimmed = () => own.address.trim().replace(/\/+$/, '');
let timer: ReturnType<typeof setTimeout> | undefined;

/** Asks the server at the address typed for its models, once the typing has paused. A server that does not answer is
 *  no error: the model is typed instead. */
function look(wait = 400) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const address = trimmed();
    if (!address) return ((own.models = null), redraw());
    const gone = () => address !== trimmed();
    void call('own_model.list', { address }).then(
      ({ models }) => !gone() && ((own.models = models), !own.model && models[0] && (own.model = models[0]), redraw()),
      () => !gone() && ((own.models = null), redraw()));
  }, wait);
}

/** Looks for a server on this machine at Ollama's usual address; one that does not answer costs nothing and says nothing. */
const detect = () => void call('own_model.list', { address: OLLAMA }).then(({ models }) => ((own.found = models), redraw()), () => own.found && ((own.found = null), redraw()));

/** Opens the three fields: with `address` (a server found), else the own model's, else empty. */
export function openOwn(address?: string) {
  const set = pref('own_model');
  Object.assign(own, { open: true, address: address ?? set?.address ?? '', model: address ? '' : (set?.model ?? ''), key: '', models: null, err: '' });
  look(0);
  redraw();
}

/** A server answers on this machine at Ollama's usual address, and no own model is set up. */
export const foundOllama = () => !pref('own_model') && !!own.found;
/** Looks for one, once, as the page that offers it appears. */
export const useFound = () => useEffect(() => void (pref('own_model') || !serves('own_model.list') || detect()), [!!pref('own_model')]);

const setUp = (then?: () => void) => {
  const address = trimmed(), model = own.model.trim();
  if (!address || !model) return (own.err = 'Local model needs an address and a model.', redraw());
  void call('own_model.set', { address, model, key: own.key.trim() || undefined }).then(() => ((own.open = false), (own.key = ''), redraw(), then?.()), (e) => ((own.err = said(e)), redraw()));
};
const takeAway = () => void call('own_model.remove', {}).then(() => ((own.open = false), redraw()), fail);

/** The three fields, in place: the address, the model (a chooser once the server has answered with its models, else
 *  typed) and the key, if the server wants one, shown as dots. `then` runs once the model is set up. */
export function OwnFields({ then }: { then?: () => void }) {
  if (!own.open) return null;
  const set = pref('own_model'), keyed = pref('keys').includes(trimmed());
  const type = (what: 'address' | 'model' | 'key') => (e: Event) => ((own[what] = (e.currentTarget as HTMLInputElement).value), (own.err = ''), what === 'address' ? look() : redraw());
  const enter = (e: KeyboardEvent) => e.key === 'Enter' && !e.isComposing && (e.preventDefault(), e.stopPropagation(), setUp(then));
  const models = own.models?.length ? (own.models.includes(own.model) || !own.model ? own.models : [own.model, ...own.models]) : null;
  return (
    <div class="own" role="group" aria-label="Local model">
      <input id="own-address" class="text" aria-label="Address" spellcheck={false} autocomplete="off" maxLength={200} placeholder="Server address" value={own.address} onInput={type('address')} onKeyDown={enter} />
      {models ? <MenuChip name="Model" value={own.model} options={models.map(m=>({value:m,label:m}))} choose={m=>{own.model=m;redraw();}} />
        : <input id="own-model" class="text" aria-label="Model" placeholder="Model name" spellcheck={false} autocomplete="off" maxLength={200} value={own.model} onInput={type('model')} onKeyDown={enter} />}
      <input id="own-key" class="text" aria-label="Key" type="password" autocomplete="off" spellcheck={false} maxLength={512} placeholder={keyed ? '••••••••' : 'Server key (optional)'} value={own.key} onInput={type('key')} onKeyDown={enter} />
      {own.err && <Failed class="v">{own.err}</Failed>}
      <div class="rank-f">
        <button type="button" class="btn" onClick={() => setUp(then)}>Use</button>
        <button type="button" class="btn" onClick={() => ((own.open = false), redraw())}>Cancel</button>
        {set && <button type="button" class="btn" onClick={takeAway}>Remove</button>}
      </div>
    </div>
  );
}

/** The own model's row while it is not set up, under ChatGPT's: its name and the button that opens the fields; where a
 *  server answers on this machine, "Ollama on this Mac" and "Use…" with its address already there. Set up, it is a row
 *  of the list like the others (`Ranks`). The fields open under it. */
export function OwnRow(){
  useFound();
  const button = useRef<HTMLButtonElement>(null), wasOpen = useRef(false);
  useLayoutEffect(() => {
    if (own.open) document.getElementById('own-address')?.focus();
    else if (wasOpen.current) button.current?.focus();
    wasOpen.current = own.open;
  }, [own.open]);
  useLayoutEffect(() => () => { own.open = false; own.key = ''; clearTimeout(timer); }, []);
  const set=pref('own_model');
  // While the fields are open the address is in its own field, not said twice.
  return <>{set && !own.open && <span class="v">{set.address}</span>}{!own.open && <button type="button" ref={button} class="btn" onClick={()=>openOwn(!set&&foundOllama()?OLLAMA:undefined)}>{set?'Change':foundOllama()?`Ollama on ${HERE}`:'Set up…'}</button>}
    {set && !own.open && <button type="button" class="btn" onClick={takeAway}>Remove</button>}<OwnFields/></>;
}

const SERVICES = [
  { name: 'OpenAI', server: 'https://api.openai.com', model: 'gpt-transcribe' },
  { name: 'Groq', server: 'https://api.groq.com/openai', model: 'whisper-large-v3-turbo' },
] as const;
const LANGUAGES: [string, string][] = [['de', 'German'], ['en', 'English'], ['fr', 'French'], ['es', 'Spanish'], ['it', 'Italian'], ['nl', 'Dutch'], ['pl', 'Polish'], ['pt', 'Portuguese']];
export const serviceName = (server: string) => SERVICES.find((s) => s.server === server)?.name ?? server.replace(/^https?:\/\//, '');
const setKey = (server: string, key: string) => call('key.set', { server, key });

/** A key is only ever written: once stored, all that shows is that one is, and the way to remove it. */
function Key({ server, value, onInput }: { server: string; value?: string; onInput?: (v: string) => void }) {
  const [err, say] = useState('');
  if (pref('keys').includes(server))
    return <><span class="v">Saved {KEYS_KEPT[0]!.toLowerCase()}{KEYS_KEPT.slice(1)}</span><button type="button" class="btn" onClick={() => void call('key.remove', { server }).catch(fail)}>Remove</button></>;
  return (
    <>
      <input class="text wide" type="password" aria-label="Key" autocomplete="off" spellcheck={false} maxLength={512} placeholder="Key"
        value={value} onInput={(e) => (say(''), onInput?.(e.currentTarget.value))}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || onInput || !e.currentTarget.value.trim()) return;
          const field = e.currentTarget;
          void setKey(server, field.value.trim()).then(() => (field.value = ''), (x) => say(said(x)));
        }} />
      {err && <Failed as="span" class="v">{err}</Failed>}
    </>
  );
}

const useLocal = () => void call('delete', { c: 'prefs', id: 'speech_by' }).catch(fail);
// Once its model is here, this Mac is what turns speech into text: the service the person used until then is let go.
watch((now, was) => was?.model === 'fetching' && now.model === 'ready' && pref('speech_by') && useLocal());
/** Which of the two the person is looking at, when it is not the one in use: this Mac while it is being set up. */
let shown: 'local' | '' = '';
const mb = (bytes: number) => `${Math.round(bytes / 1e6)} MB`;
const MODEL = 'Whisper large-v3 turbo';
const WHERE = 'Where your speech becomes text', SPOKEN = 'Languages you speak';

/** "On this Mac": what it needs, how far that is, that it is ready and what it takes, or why it failed. */
function OnThisMac({ l, used }: { l: Local | null; used: boolean }) {
  const [err, say] = useState('');
  const act = (what: 'install' | 'stop' | 'remove') => (say(''), void model(what).catch((e) => say(said(e))));
  if (!l) return <span class="v dim">Checking…</span>;
  if (!l.supported) return <span class="v dim">Not available on this system. Voice needs a speech service here.</span>;
  const part = l.have > 0 && l.have < l.of;
  return (
    <>
      {l.model === 'ready' && <><span class="v">{used ? 'Ready' : 'Ready, not in use'}, {MODEL}, {mb(l.of)} on {HERE}</span><button type="button" class="btn" onClick={() => act('remove')}>Remove</button></>}
      {l.model === 'fetching' && (
        <>
          <span class="v" role="status">Downloading {Math.floor((100 * l.have) / l.of)}% of {mb(l.of)}</span>
          <Loading local label="Speech model download" transfer={{ have: l.have, total: l.of, stop: () => act('stop') }} />
        </>
      )}
      {l.model === 'none' && (
        <>
          <span class="v">{part ? `Stopped at ${Math.floor((100 * l.have) / l.of)}% of ${mb(l.of)}` : `Needs a model first: ${MODEL}, ${mb(l.of)}`}</span>
          <button type="button" class="btn" onClick={() => act('install')}>{part ? 'Resume download' : 'Download model'}</button>
          {part && <button type="button" class="btn" onClick={() => act('remove')}>Remove</button>}
        </>
      )}
      {l.model === 'failed' && (
        <>
          <Failed as="span" class="v">{l.error}</Failed>
          {part && <span class="v">{mb(l.have)} saved</span>}
          <button type="button" class="btn" onClick={() => act('install')}>{part ? 'Resume download' : 'Try again'}</button>
          {l.have > 0 && <button type="button" class="btn" onClick={() => act('remove')}>Remove</button>}
        </>
      )}
      {err && <Failed as="span" class="v">{err}</Failed>}
    </>
  );
}

/** Settings, "Speech": where what the person says is turned into text, on this Mac or by a service, what each needs,
 *  and the languages they speak. */
export function Speech() {
  const by = pref('speech_by'), languages = pref('speech_languages'), l = local.now;
  const here = !by || shown === 'local', fetched = l?.model === 'ready';
  // Asked again whenever Settings opens: the host looks at the file.
  useEffect(() => void model().catch(() => {}), []);
  const toggle = (code: string) => {
    const next = languages.includes(code) ? languages.filter((x) => x !== code) : [...languages, code].slice(0, 4);
    void call('put', { c: 'prefs', id: 'speech_languages', patch: next }).catch(fail);
  };
  // This Mac is chosen by having its model; until then choosing it only shows what it needs.
  const choose = (where: 'local' | 'service') => {
    shown = where === 'local' ? 'local' : '';
    if (where === 'service' && !by) open({ kind: 'speech' });
    else if (where === 'local' && by && fetched) useLocal();
    else redraw();
  };
  // What changes for the person, in the state they are in: where their speech goes, or what it waits for.
  const svc = by ? serviceName(by.server) : '';
  const hint = !here ? `The speech service receives the recording when you stop dictation.`
    : fetched ? `What you say becomes text on ${HERE} and is sent nowhere.`
      : l?.model === 'failed' ? `The download did not finish: try again${by ? `; until then ${svc} goes on turning your speech into text` : ', or choose a speech service meanwhile'}.`
        : l?.supported ? `Its model is downloaded once from huggingface.co; ${by ? `until it is here, ${svc} goes on turning your speech into text` : `after that, what you say becomes text on ${HERE} and is sent nowhere`}.`
          : l ? 'The speech service receives the recording when you stop dictation.'
            : `Align52 is checking what ${HERE} needs to turn your speech into text.`;
  return (
    <>
      <Row name={WHERE} hint={hint}>
        <Choice name={WHERE} value={here ? 'local' : 'service'} all={[['local', 'On ' + HERE], ['service', 'At a speech service']]} set={choose} />
        {here ? <OnThisMac l={l} used={!by} /> : <><span class="v">By {svc}, {by.model}</span><button type="button" class="btn" onClick={() => open({ kind: 'speech' })}>Change…</button></>}
      </Row>
      {by && !here && <Row name={`Key for ${svc}`} hint={`Sent only to ${svc}, with each recording, and never shown again.`}><Key server={by.server} /></Row>}
      <Row name={SPOKEN} hint={!languages.length ? 'Any language is listened for; choosing yours, up to four, helps Align52 write down the right words.'
        : `What you say is written in whichever of these you speak${languages.length >= 4 ? '; turn one off to choose another' : ', up to four'}.`}>
        <MenuChip name={SPOKEN} value="" label={LANGUAGES.filter(([k])=>languages.includes(k)).map(([,v])=>v).join(', ') || 'Any language'} checked={languages}
          options={LANGUAGES.map(([value,label])=>({value,label}))} choose={toggle} disabled={k=>!languages.includes(k) && languages.length>=4}/>
      </Row>
    </>
  );
}

/** Choosing a speech service: which, its address and model, its key, exactly what is sent and where, before anything
 *  is stored. Allow writes the preference, and the key if one was typed. */
export function SpeechSheet() {
  const by = pref('speech_by'), t = terms.speech;
  const [server, setServer] = useState<string>(by?.server ?? SERVICES[0].server);
  const [model, setModel] = useState<string>(by?.model ?? SERVICES[0].model);
  const [other, setOther] = useState(!!by && !SERVICES.some((s) => s.server === by.server));
  const [key, typeKey] = useState('');
  const [err, say] = useState('');
  useEffect(() => void loadTerms(), []);
  const at = server.trim().replace(/\/+$/, ''), asks = model.trim();
  const done = () => {
    open({ kind: 'settings', at: 'voice' });
    // “Frames”. Voice rebuilds its controls after the consent sheet closes.
    // Return to Change for a saved service or the visible service choice.
    page.focus = (scope) => {
      const row = [...scope.querySelectorAll('.set > .t')].find((t) => t.getAttribute('title') === WHERE)?.closest('.set');
      if (!row) return null;
      const sel = by ? '.btn' : '.surface-chip, .seg button:last-child';
      return [...row.querySelectorAll<HTMLElement>(sel)].find((n) => n.getClientRects().length && getComputedStyle(n).visibility === 'visible') ?? null;
    };
  };
  const same = !!by && by.server === at && by.model === asks && !key.trim();
  const allow = async () => {
    if (!at || !asks) return say('A speech service needs an address and a model.');
    try {
      await call('put', { c: 'prefs', id: 'speech_by', patch: { server: at, model: asks } });
      if (key.trim()) await setKey(at, key.trim());
      done();
    } catch (e) {
      say(said(e));
    }
  };
  const acts: Act[] = same
    ? [{ k: '⌘⌫', label: 'Turn off', do: () => void call('delete', { c: 'prefs', id: 'speech_by' }).then(done, fail) }, { k: 'esc', label: 'Close', do: done }]
    : [{ k: '↩', label: by ? 'Use this service' : 'Allow', kind: 'primary', do: () => void allow() }, { k: 'esc', label: by ? 'Close' : 'Not now', do: done }];
  const selectService = (value: string) => {
    const service = SERVICES.find(s => s.server === value);
    setOther(!service);
    if (service) { setServer(service.server); setModel(service.model); }
    else if (SERVICES.some(s => s.server === at)) { setServer(''); setModel(''); }
    say('');
  };
  const enter = (e: KeyboardEvent) => e.key === 'Enter' && !e.isComposing && (e.preventDefault(), void allow());
  return (
    <Frame size="md" title={by ? 'The speech service' : 'Use a speech service'} acts={acts}>
      <div class="terms">
        <p>The speech service receives the recording when you stop dictation and returns the text. Align52 keeps no recording.</p>
        <Row name="Service">
          <Choice name="Service" value={!other && SERVICES.some(s => s.server === at) ? at : ''}
            all={[...SERVICES.map(s => [s.server, s.name] as [string, string]), ['', 'Another server']]} set={selectService} />
        </Row>
        <Row name="Address">
          <input class="text wide" aria-label="Address" spellcheck={false} autocomplete="off" maxLength={200} placeholder="https://" value={server} readOnly={!other && SERVICES.some((s) => s.server === at)}
            onInput={(e) => (setServer(e.currentTarget.value), say(''))} onKeyDown={enter} />
          {/^http:/.test(at) && <p class="hint warn" role="alert">The connection to {at} would send the recording and any service key without encryption.</p>}
        </Row>
        <Row name="Model"><input class="text wide" aria-label="Model" spellcheck={false} autocomplete="off" maxLength={100} value={model} onInput={(e) => (setModel(e.currentTarget.value), say(''))} onKeyDown={enter} /></Row>
        <Row name="Key"><Key server={at} value={key} onInput={typeKey} /></Row>
        {err && <Failed class="v">{err}</Failed>}
        <h3>{at ? `Data sent to ${serviceName(at)}` : 'Data sent to the speech service'}</h3>
        <ul class="sends">{(t?.sent ?? []).map((s) => <li>{s}</li>)}</ul>
        {t && <p>Sent to <code>{at || 'the address above'}{t.path}</code>. One recording is at most {t.seconds % 60 ? `${t.seconds} s` : `${t.seconds / 60} min`}.</p>}
      </div>
    </Frame>
  );
}
