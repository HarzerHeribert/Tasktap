// Measure the returned SVG in its own, script-disabled document. Only the supplied
// SVG is served, so checking a model's answer cannot load linked resources.
const assert = require('node:assert/strict');

async function checkTreeDrawing(browser, scratch, answer) {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 1200, height: 760 } });
  const url = 'http://drawing.invalid/tree.svg';
  try {
    await page.route('**/*', route => route.request().url() === url
      ? route.fulfill({ contentType: 'image/svg+xml', headers: { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" }, body: answer })
      : route.abort());
    await page.goto(url);
    const result = await page.evaluate(source => {
      const root = document.documentElement;
      const original = new DOMParser().parseFromString(source, 'image/svg+xml');
      const tokens = d => (d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g) ?? [])
        .map(token => Number.isFinite(Number(token)) ? Number(token) : token).join(' ');
      const paths = svg => [...svg.querySelectorAll('path[d]')].map(el => tokens(el.getAttribute('d')));
      const strokes = new Set(paths(original));
      const echo = paths(root).some(d => strokes.has(d));
      const visible = el => !el.closest('defs,marker,symbol,clipPath,mask') &&
        el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      const texts = [...root.querySelectorAll('text')].filter(visible).map(el => {
        const box = el.getBoundingClientRect();
        return { value: el.textContent.trim(), x: box.x + box.width / 2, y: box.y + box.height / 2 };
      });
      const geometry = [...root.querySelectorAll('rect,circle,ellipse,polygon,polyline,line,path')].filter(visible);
      const nodes = geometry.filter(el => /^(rect|circle|ellipse|polygon)$/.test(el.localName) ||
        (el.localName === 'path' && /z\s*$/i.test(el.getAttribute('d'))));
      const points = el => {
        const matrix = el.getScreenCTM(), length = el.getTotalLength();
        return Array.from({length: 41}, (_, i) => el.getPointAtLength(length * i / 40).matrixTransform(matrix));
      };
      const branches = geometry.filter(el => !nodes.includes(el)).map(el => ({
        line: points(el), arrowAtStart: getComputedStyle(el).markerStart !== 'none',
        arrowAtEnd: getComputedStyle(el).markerEnd !== 'none',
      }));
      const inside = (point, shape) => shape.isPointInFill(new DOMPoint(point.x, point.y).matrixTransform(shape.getScreenCTM().inverse()));
      const nodeFor = word => nodes.filter(shape => texts.some(t => word.test(t.value) && inside(t, shape)))
        .sort((a,b) => area(a) - area(b))[0];
      function area(el) { const r = el.getBoundingClientRect(); return r.width * r.height; }
      const build = nodeFor(/build|ready|approv|proceed|✓|✔/i);
      const redraw = nodeFor(/draw|revis|return|rework|retry|↩/i);
      const decision = nodeFor(/review|\?|marks|decision|clear/i);
      const distinct = new Set([build, redraw, decision]).size === 3 && !!(build && redraw && decision);
      // One connector must reach the boundary of both nodes. Its condition
      // must lie nearer that connector than the one going to the other child.
      const unit = root.viewBox?.baseVal.width ? root.getScreenCTM().a * root.viewBox.baseVal.width : root.getBoundingClientRect().width;
      const distance = (point, edge) => Math.min(...edge.map(p => Math.hypot(p.x - point.x, p.y - point.y)));
      function connected(child) {
        const parentBorder = points(decision), childBorder = points(child);
        const joins = (a,b) => distance(a, parentBorder) <= unit * .025 && distance(b, childBorder) <= unit * .025;
        return branches.filter(({line, arrowAtStart, arrowAtEnd}) => {
          const start = line[0], end = line.at(-1);
          return (!arrowAtStart && joins(start, end)) || (!arrowAtEnd && joins(end, start));
        });
      }
      const links = [];
      if (distinct) {
        const left = connected(build), right = connected(redraw);
        for (const [word, own, other] of [['All clear', left, right], ['Has marks', right, left]]) {
          const labels = texts.filter(t => t.value === word);
          links.push(labels.length === 1 && own.some(edge => !other.includes(edge) &&
            distance(labels[0], edge.line) < Math.min(unit * .14, ...other.map(e => distance(labels[0], e.line))) &&
            ![decision,build,redraw].some(shape => inside(labels[0], shape))));
        }
      }
      return { kind: root.getAttribute('data-kind'), view: root.getAttribute('data-view'), echo,
        labels: texts.map(t => t.value), distinct, links };
    }, scratch);
    assert.equal(result.echo, false, 'The answer echoes an input path');
    assert.match(result.kind ?? '', /tree/i);
    assert.match(result.view ?? '', /^flow$/i);
    assert.ok(result.distinct, 'Expected a decision, a build node and a return node, each with its meaning inside its own shape: ' + result.labels.join(', '));
    assert.deepEqual(result.links, [true, true], 'Each condition must label the connector from the decision to its own destination');
    return result;
  } finally {
    await page.close();
  }
}
module.exports = { checkTreeDrawing };
