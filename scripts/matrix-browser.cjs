// Rule 8 runs hundreds of isolated contexts. Recycle WebKit between complete
// batches so a stalled network process cannot strand the remaining photographs.
module.exports = function matrixBrowser(engine) {
  let browser, count = 0;
  return {
    async batch() {
      if (engine.name() === 'webkit' && count >= 6) {
        await browser.close();
        browser = undefined;
        count = 0;
      }
      count++;
      return browser ??= await engine.launch();
    },
    close() { return browser?.close(); },
  };
};
