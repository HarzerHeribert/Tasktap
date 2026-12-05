import { Failed, Loading } from '../signs/index.tsx';
// “The picture panel”: animation belongs to a visible preview. Frame timing
// is measured here. Watts, where available, are the whole machine's reading.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Row } from './form.tsx';
import { call, records } from '../page.ts';
import { Motion } from '../motion/motion.tsx';
import { LevelVoice } from '../speech/level.ts';

function useVisible(el: { current: HTMLElement | null }) {
  const [visible, set] = useState(false);
  useEffect(() => {
    let intersects = false;
    const update = () => set(intersects && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      intersects = !!entry?.isIntersecting;
      update();
    });
    if (el.current) observer.observe(el.current);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return visible;
}

function useFrames(active: boolean, render?: (ms: number) => void) {
  const [fps, setFps] = useState(0),
    [watts, setWatts] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    let alive = true,
      next = 0,
      start = performance.now(),
      frames = 0,
      sample = -Infinity;
    const frame = (ms: number) => {
      render?.(ms);
      frames++;
      if (ms - start >= 700) {
        setFps(Math.round((1000 * frames) / (ms - start)));
        start = ms;
        frames = 0;
        if (ms - sample > 5000) {
          sample = ms;
          void call('host.picture_power', {}).then(
            (v) => {
              if (alive) setWatts(v);
            },
            () => {},
          );
        }
      }
      next = requestAnimationFrame(frame);
    };
    next = requestAnimationFrame(frame);
    return () => {
      alive = false;
      cancelAnimationFrame(next);
    };
  }, [active, render]);
  return (
    <output class="picture-cost">
      {fps > 0 && `${render ? '' : 'Window '}${fps} fps`}
      {typeof watts === 'number' && `   ${watts.toFixed(1)} W system`}
    </output>
  );
}

export function LocalProject({ address }: { address: string }) {
  const box = useRef<HTMLDivElement>(null),
    visible = useVisible(box);
  const [status, set] = useState<'loading' | 'ready' | 'down'>('loading'),
    [retry, again] = useState(0);
  useEffect(() => {
    let live = true;
    call('host.frame', { listens: address }).then(
      (r) => {
        if (live) set(r.listens ? 'ready' : 'down');
      },
      () => {
        if (live) set('down');
      },
    );
    return () => {
      live = false;
    };
  }, [address, retry]);
  const cost = useFrames(visible && status === 'ready');
  return (
    <div ref={box}>
      {status === 'ready' ? (
        <>
          <iframe title={address} src={address} sandbox="allow-scripts allow-forms allow-same-origin" referrerpolicy="no-referrer" />
          {cost}
        </>
      ) : status === 'down' ? (
        <p role="status">
          No server is responding at {address}.{' '}
          <button class="btn" onClick={() => again(retry + 1)}>
            Reload preview
          </button>
        </p>
      ) : (
        <Loading />
      )}
    </div>
  );
}

export function Shader({ source }: { source: string }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    visible = useVisible(canvas);
  const [error, say] = useState(''),
    [running, play] = useState(!matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [draw, setDraw] = useState<((ms: number) => void) | undefined>();
  const [params, setParams] = useState<string[]>([]),
    values = useRef<Record<string, number>>({});
  useEffect(() => {
    const el = canvas.current!,
      gl = el.getContext('webgl2', { alpha: false, antialias: false });
    if (!gl) {
      say('WebGL 2 is unavailable.');
      return;
    }
    const program = gl.createProgram()!,
      shaders: WebGLShader[] = [];
    try {
      for (const [kind, text] of [
        [
          gl.VERTEX_SHADER,
          '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}',
        ],
        [gl.FRAGMENT_SHADER, source],
      ] as const) {
        const stage = gl.createShader(kind)!;
        shaders.push(stage);
        gl.shaderSource(stage, text);
        gl.compileShader(stage);
        if (!gl.getShaderParameter(stage, gl.COMPILE_STATUS))
          throw new Error(gl.getShaderInfoLog(stage) || 'The shader could not compile.');
        gl.attachShader(program, stage);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw new Error(gl.getProgramInfoLog(program) || 'The shader could not link.');
      const sliders = new Map<string, WebGLUniformLocation>();
      for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
        const info = gl.getActiveUniform(program, i)!;
        if (info.type === gl.FLOAT && info.size === 1 && info.name !== 'u_time')
          sliders.set(info.name, gl.getUniformLocation(program, info.name)!);
      }
      const time = gl.getUniformLocation(program, 'u_time'),
        resolution = gl.getUniformLocation(program, 'u_resolution');
      values.current = {};
      setParams([...sliders.keys()]);
      const began = performance.now();
      const render = (ms: number) => {
        const w = Math.max(1, el.clientWidth),
          h = Math.max(1, el.clientHeight);
        if (el.width !== w || el.height !== h) {
          el.width = w;
          el.height = h;
        }
        gl.viewport(0, 0, w, h);
        gl.useProgram(program);
        gl.uniform2f(resolution, w, h);
        gl.uniform1f(time, (ms - began) / 1000);
        for (const [name, loc] of sliders) gl.uniform1f(loc, values.current[name] ?? 0.5);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      say('');
      render(began);
      setDraw(() => render);
    } catch (e) {
      say(String(e));
      setDraw(undefined);
    }
    return () => {
      for (const shader of shaders) gl.deleteShader(shader);
      gl.deleteProgram(program);
    };
  }, [source]);
  const cost = useFrames(visible && running && !!draw, draw);
  return (
    <div>
      <canvas ref={canvas} aria-label="Fragment shader" />
      {error ? (
        <Failed as="pre">{error}</Failed>
      ) : (
        <>
          <div class="picture-tools">
            <button class="btn" onClick={() => play(!running)}>
              {running ? 'Pause' : 'Play'}
            </button>
            {cost}
          </div>
          {params.map((name) => (
            <Row key={name} name={name}>
              <input
                aria-label={name}
                type="range"
                min="0"
                max="1"
                step=".01"
                defaultValue="0.5"
                onInput={(e) => {
                  values.current[name] = e.currentTarget.valueAsNumber;
                  draw?.(performance.now());
                }}
              />
            </Row>
          ))}
        </>
      )}
    </div>
  );
}

// Board 05 keeps the recording and its transport in one pane. Native media
// elements decode the file; the app supplies the keys and the timeline.
export function MediaKeys({ media, kind }: { media: {current: HTMLMediaElement|null}; kind:'audio'|'video' }) {
  const [playing,play]=useState(false), [at,seek]=useState(0), [length,duration]=useState(0);
  const [muted,mute]=useState(false), [error,say]=useState('');
  useEffect(()=>{
    const el=media.current;
    if (!el) return;
    const sync=()=>{
      play(!el.paused && !el.ended);
      seek(el.currentTime);duration(Number.isFinite(el.duration)?el.duration:0);mute(el.muted);
    };
    const events=['timeupdate','loadedmetadata','durationchange','volumechange','play','pause','ended'];
    for(const name of events) el.addEventListener(name,sync);
    sync();
    return ()=>{for(const name of events)el.removeEventListener(name,sync);};
  },[media]);
  return <div class="media-keys">
    <button type="button" class="btn" onClick={()=>playing ? media.current?.pause() : void media.current?.play().catch(e=>say(String(e)))}>{playing?'Pause':'Play'} {kind}</button>
    {length>0 && <input class="picture-range" type="range" aria-label={'Position in '+kind} min={0} max={length} step=".05" value={at} onInput={e=>{if(media.current)media.current.currentTime=e.currentTarget.valueAsNumber;}}/>}
    <button type="button" class="btn" aria-pressed={muted} onClick={()=>{if(media.current)media.current.muted=!muted;}}>{muted?'Unmute':'Mute'}</button>
    {kind==='video' && document.fullscreenEnabled && <button class="btn" onClick={()=>{const panel=media.current?.closest('.picture-panel');void (panel?.querySelector('.picture-zoom') ? panel : media.current?.parentElement)?.requestFullscreen().catch(e=>say(String(e)));}}>Full screen</button>}
    {error && <Failed as="span">{error}</Failed>}
  </div>;
}

export function AudioPicture({ url }: { url: string }) {
  const audio = useRef<HTMLAudioElement>(null),
    sampler = useRef<AudioContext | null>(null);
  const [voice, setVoice] = useState<LevelVoice>(),
    [playing, setPlaying] = useState(false);
  useEffect(
    () => () => {
      if (sampler.current) void sampler.current.close();
    },
    [],
  );
  const start = () => {
    if (!sampler.current) {
      const context = new AudioContext(),
        analyser = context.createAnalyser();
      sampler.current = context;
      context.createMediaElementSource(audio.current!).connect(analyser);
      analyser.connect(context.destination);
      const samples = new Float32Array(analyser.fftSize);
      setVoice(
        new LevelVoice(() => {
          analyser.getFloatTimeDomainData(samples);
          return Math.min(1, 3 * Math.sqrt(samples.reduce((n, v) => n + v * v, 0) / samples.length));
        }),
      );
    }
    void sampler.current.resume();
    setPlaying(true);
  };
  return (
    <div class="picture-audio">
      <Motion
        look={{ style: 'slats' }}
        state={playing ? 'listening' : 'idle'}
        source={voice}
        min={[32, 20]}
        pace={playing ? 'live' : 'still'}
      />
      <MediaKeys media={audio} kind="audio"/>
      <audio
        ref={audio}
        src={url}
        crossOrigin="anonymous"
        preload="metadata"
        onPlay={start}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
    </div>
  );
}
