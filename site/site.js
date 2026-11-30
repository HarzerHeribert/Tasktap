(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  // The underlined phrases turn the window to the screen they name.
  const stage = document.getElementById('stage');
  const planeOf = { terminal: 'terminal', flow: 'part', screen: 'part', board: 'board' };
  const says = [...document.querySelectorAll('.say')];
  const show = name => {
    stage.dataset.scene = name;
    says.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.show === name)));
    stage.querySelectorAll('.plane').forEach(p => p.classList.toggle('on', p.dataset.plane === planeOf[name]));
  };
  for (const button of says) {
    const select = () => show(button.dataset.show);
    button.addEventListener('pointerenter', select);
    button.addEventListener('focus', select);
    button.addEventListener('click', event => {
      select();
      if (event.detail && !fine.matches && innerWidth <= 980) {
        stage.scrollIntoView({ block: 'center', behavior: motion.matches ? 'instant' : 'smooth' });
      }
    });
  }

  const onWindows = document.documentElement.classList.contains('windows');
  const primary = document.getElementById('download-main');
  const other = document.getElementById('download-other');
  const line = document.getElementById('line');
  if (onWindows) {
    const mac = primary.href;
    primary.href = other.href;
    primary.textContent = 'Download for Windows';
    other.href = mac;
    other.textContent = 'Mac';
    line.textContent = 'irm https://harzerheribert.github.io/Tasktap/install.ps1 | iex';
  }

  const copy = document.getElementById('copy');
  const said = document.getElementById('said');
  const platform = onWindows ? 'Windows' : 'Mac';
  copy.setAttribute('aria-label', 'Copy the ' + platform + ' install line');
  copy.hidden = false;
  let reset;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(line.textContent);
      copy.textContent = 'Copied';
      said.textContent = 'Copied the ' + platform + ' install line';
    } catch {
      getSelection().selectAllChildren(line);
      said.textContent = 'Selected: press ' + (/Mac/.test(navigator.platform) && !onWindows ? '⌘C' : 'Ctrl+C');
      copy.textContent = said.textContent;
    }
    clearTimeout(reset);
    reset = setTimeout(() => { copy.textContent = 'Copy'; said.textContent = ''; }, 2400);
  });
  // The light: shafts through a prism on a dark wall, in the colours of the app's lit edge. Drawn at half size; it is soft.
  const canvas = document.getElementById('light');
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
  let drawLight = () => {};
  if (gl) {
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, make(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(prog, make(gl.FRAGMENT_SHADER, `
      precision highp float;
      uniform vec2 res; uniform float time; uniform vec2 ptr;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
      float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
      vec3 lit(float t){
        vec3 c0 = vec3(.725,.541,.369), c1 = vec3(.929,.804,.651), c2 = vec3(.969,.973,.980), c3 = vec3(.663,.753,.875), c4 = vec3(.482,.573,.769), c5 = vec3(.647,.541,.651);
        t = clamp(t, 0., 1.);
        if (t < .18) return mix(c0, c1, t / .18);
        if (t < .40) return mix(c1, c2, (t - .18) / .22);
        if (t < .62) return mix(c2, c3, (t - .40) / .22);
        if (t < .82) return mix(c3, c4, (t - .62) / .20);
        return mix(c4, c5, (t - .82) / .18);
      }
      void main(){
        vec2 uv = gl_FragCoord.xy / res;
        vec2 p = (gl_FragCoord.xy - .5 * res) / res.y;
        float a = -.32; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
        float t = time * .03;
        float x = q.x + (fbm(vec2(q.y * .8 + t, q.x * .5 - t * .5)) - .5) * .5 + (ptr.x - .5) * .05;
        float shafts = exp(-pow(abs(x - .40) / .21, 2.)) * .95 + exp(-pow(abs(x - .03) / .08, 2.)) * .42 + exp(-pow(abs(x - .78) / .11, 2.)) * .55;
        float along = .35 + .65 * fbm(vec2(q.y * 1.3 - t * 1.4, x * 1.7 + 3.));
        float fall = smoothstep(-.05, .7, uv.x) * smoothstep(-.3, .45, uv.y) * (1. - smoothstep(.6, 1.35, uv.y));
        vec3 col = lit((x + .08) / .95 + .05 * sin(t * 2.)) * shafts * along * fall * .62;
        col += (hash(gl_FragCoord.xy + fract(time) * 61.) - .5) * .014;
        gl_FragColor = vec4(vec3(.039, .039, .043) + col, 1.);
      }`));
    gl.linkProgram(prog);
    if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const at = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
      const u = n => gl.getUniformLocation(prog, n);
      const size = () => { canvas.width = Math.ceil(innerWidth / 2); canvas.height = Math.ceil(innerHeight / 2); gl.viewport(0, 0, canvas.width, canvas.height); };
      size();
      addEventListener('resize', () => { size(); drawLight(motion.matches ? 4000 : performance.now(), .5); });
      canvas.hidden = false;
      const res = u('res'), time = u('time'), ptr = u('ptr');
      drawLight = (now, px) => { gl.uniform2f(res, canvas.width, canvas.height); gl.uniform1f(time, now / 1000); gl.uniform2f(ptr, px, .5); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    }
  }

  let frame, nx = .5, ny = .5, cx = .5, cy = .5, moved = -Infinity;
  addEventListener('pointermove', event => {
    nx = event.clientX / innerWidth;
    ny = event.clientY / innerHeight;
    moved = performance.now();
  });
  function tick(now) {
    const idle = now - moved > 3000;
    cx += ((idle ? .5 + .22 * Math.sin(now / 4200) : nx) - cx) * .06;
    cy += ((idle ? .5 + .2 * Math.sin(now / 5100 + 1.1) : ny) - cy) * .06;
    if (fine.matches && innerWidth > 980) {
      stage.style.setProperty('--ry', (17 - (cx - .5) * 9).toFixed(2) + 'deg');
      stage.style.setProperty('--rx', (9 + (cy - .5) * 6).toFixed(2) + 'deg');
    }
    drawLight(now, cx);
    frame = requestAnimationFrame(tick);
  }
  function restart() {
    cancelAnimationFrame(frame);
    stage.style.removeProperty('--rx');
    stage.style.removeProperty('--ry');
    if (motion.matches) drawLight(4000, .5);
    else if (!document.hidden) frame = requestAnimationFrame(tick);
  }
  motion.addEventListener('change', restart);
  document.addEventListener('visibilitychange', restart);
  restart();
})();
