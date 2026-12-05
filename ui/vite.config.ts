import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { MARK_FILES, markDataUri } from './src/marks.ts';

// Inline the unmodified official mark files from public/ as data URIs so every agent mark paints
// on the first frame with zero network fetch and zero blank flash.
const markData = Object.fromEntries(
  Object.values(MARK_FILES).map((info) => [
    info.href,
    markDataUri(info.href, readFileSync(new URL('./public/' + info.href, import.meta.url))),
  ]),
);

// The workspace page is built into dist/ for the host to embed. public/ holds the licences of the
// terminal's typefaces, copied as they are.
export default defineConfig({
  base: './',
  define: { __MARK_DATA__: JSON.stringify(markData) },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: {
    target: 'safari16',
    // xterm.js and its WebGL renderer are most of the workspace page; one file is fine in an app.
    chunkSizeWarningLimit: 800,
    rollupOptions: { input: { workspace: 'workspace.html' } },
  },
});
