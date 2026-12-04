// Count rendered controls independently of their styling. Keep the window chrome
// alongside the surface so a repeated Composer or pane key is visible in the audit.
module.exports = async (page, name) => {
  await require('./flat-check.cjs').checkpoint(page,name);
  const file = process.env.ALIGN52_KEY_INVENTORY;
  if (!file) return;
  const controls = await page.evaluate(() => {
    const surface = [], chrome = [];
    for (const el of document.querySelectorAll('button,a[href],input:not([type=hidden]),textarea,[role=button]:not(button),[role=tab]:not(button),[tabindex="0"]:not(button):not(input):not(textarea):not([role=tabpanel]):not(#main)')) {
      const r = el.getBoundingClientRect(), style = getComputedStyle(el);
      if (!r.width || !r.height || style.visibility === 'hidden' || Number(style.opacity) === 0 || el.closest('[inert]')) continue;
      const label = el.getAttribute('aria-label') || el.title || el.innerText?.trim() || el.placeholder || el.type;
      const scope = el.closest('.project-page,.scratch-pad,.picture-panel,.dashboard,.result-pane,[aria-label="Package result"],[role=tabpanel][aria-label=Result]');
      (scope && !el.closest('.capture') ? surface : chrome).push(label?.replace(/\s+/g,' '));
    }
    return {surface,chrome};
  });
  require('node:fs').appendFileSync(file, JSON.stringify({name,...controls})+'\n');
};
