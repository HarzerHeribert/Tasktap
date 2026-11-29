(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const root = document.documentElement;
  const onWin = root.classList.contains('win');

  // On Windows its way to get the app comes first, for the eye and for a screen reader alike, and the keys are
  // Windows' own (the app's table, ui/src/keys.ts `answerUsual` and `keyName`).
  const win = $('.win #install .for-win');
  if (win) win.parentElement.prepend(win);
  if (onWin) for (const k of document.querySelectorAll('kbd[data-win], span[data-win]')) k.textContent = k.dataset.win;

  // A line to paste: Copy puts it on the clipboard and says so, on the key and to a screen reader; where it cannot,
  // the line is selected and the key says which keys copy it. The line is the one shown in Copy's box: at the top,
  // the visitor's system's.
  const said = $('#said');
  for (const button of document.querySelectorAll('.copy')) {
    const line = () => [...button.closest('.copies').querySelectorAll('pre')].find((pre) => pre.getClientRects().length);
    if (onWin && button.dataset.win) button.setAttribute('aria-label', button.dataset.win);
    let back = 0;
    const say = (words) => {
      button.textContent = words;
      if (said) said.textContent = words === 'Copied' ? `Copied the ${/Windows/.test(button.getAttribute('aria-label')) ? 'Windows' : 'Mac'} install line` : words;
      clearTimeout(back);
      back = setTimeout(() => ((button.textContent = 'Copy'), said && (said.textContent = '')), 2400);
    };
    const select = () => (getSelection().selectAllChildren(line()), say(`Selected: press ${onWin || !/Mac/.test(navigator.platform) ? 'Ctrl+C' : '⌘C'}`));
    button.addEventListener('click', () => {
      if (!navigator.clipboard) return select();
      navigator.clipboard.writeText(line().textContent).then(() => say('Copied'), select);
    });
  }

  // “Terminals first”. The menu choice opens the real window with a disposable agent's prompt.
  const prompt = $('#open-prompt');
  prompt?.addEventListener('click', () => {
    const chapter = $('#ask');
    let frame = chapter.querySelector('iframe');
    if (!frame) {
      frame = document.createElement('iframe');
      frame.title = 'Cuegrid waiting terminal';
      // The public demo has a local stand-in for the host. Only its fixture records change.
      frame.src = 'app/window/?focus=terminal:'+prompt.dataset.terminal;
      chapter.querySelector('picture').replaceWith(frame);
    }
    prompt.closest('details').open = false;
    frame.focus();
  });
})();
