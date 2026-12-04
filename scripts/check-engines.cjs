// Some CI checks cover both engines in one invocation. An explicit flag runs
// the same assertions in just that engine so its exit status stands alone.
const { chromium, webkit } = require('playwright');
module.exports = (defaults = [chromium, webkit]) => {
  if (process.argv.includes('--webkit')) return [webkit];
  if (process.argv.includes('--chromium')) return [chromium];
  return defaults;
};
