// Headless checks default to Chromium. Run the same assertions with --webkit.
const { chromium, webkit } = require('playwright');
module.exports = process.argv.includes('--webkit') ? webkit : chromium;
