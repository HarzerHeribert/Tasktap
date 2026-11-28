// “Frames”, change 15. The workspace opens below the screen edge. Its question
// or result can appear only after the real count has asked the host to open it.
(() => {
  const count = document.querySelector('#count'), picture = document.querySelector('#window');
  const app = () => count.contentWindow;
  let step, ready = false, revision = 0;

  function tell() {
    document.documentElement.dataset.step = step;
    const waiting = picture.hidden && !!count.contentDocument.querySelector('.notch-count');
    if (parent !== window) parent.postMessage({tasktap:'stage',step,waiting}, location.origin);
  }

  async function photograph(name) {
    const current = revision;
    const sources = small => (small ? [1,2,3] : [1,2]).map(dpr => {
      const file = 'shots/window-'+name+(small ? '-s' : '')+(dpr === 1 ? '' : '@'+dpr+'x');
      return file+'.webp '+dpr+'x';
    }).join(', ');
    const img = picture.querySelector('img');
    picture.querySelector('source').srcset = sources(true);
    img.srcset = sources(false);
    try {
      await img.decode();
    } catch {
      // Changing chapters cancels the previous decode. A missing photo keeps
      // the site's still in place until a later scene loads successfully.
      return;
    }
    if (revision === current) {
      picture.hidden = false;
      tell();
    }
  }

  function show(next, open) {
    if (!ready || !['rest','say','place','work','ask','result'].includes(next)) return;
    const current = ++revision;
    picture.hidden = true;
    delete document.documentElement.dataset.step;
    if (next !== step) {
      step = next;
      app().showChapter(step);
    }
    // Preact paints the latest records before the demonstration presses the count.
    requestAnimationFrame(() => {
      if (revision !== current) return;
      if (step === 'place' || step === 'work') void photograph(step);
      else if (open && (step === 'ask' || step === 'result')) count.contentDocument.querySelector(step === 'ask' ? '.prompt-count' : '.result-count')?.click();
      else tell();
    });
  }

  addEventListener('message', event => {
    if (event.origin !== location.origin) return;
    const m = event.data;
    if (event.source === app() && m?.tasktap === 'count-ready') {
      ready = true;
      const initial = new URLSearchParams(location.search).get('show');
      if (initial) show(initial, true);
      if (parent !== window) parent.postMessage({tasktap:'stage', ready:true}, location.origin);
    } else if (event.source === app() && m?.tasktap === 'workspace') {
      const rows = app().__fake.records;
      if ((step === 'ask' && m.at === 'question:'+rows.questions[0]?.id) ||
          (step === 'result' && m.at === 'report:'+rows.thoughts[0]?.id)) void photograph(step);
    } else if (event.source === parent && m?.tasktap === 'page') {
      if (m.do === 'scene') show(m.step, m.p >= 0.5);
      if (m.do === 'hold') document.documentElement.toggleAttribute('data-held', m.held);
    }
  });
})();
