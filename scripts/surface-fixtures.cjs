// Boards 03 and 10 use one terminal and its picture. Keep the other running
// terminals in the tab strip so the camera can see the same thing in both builds.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function arrange(records, project, terminal) {
  const tabs = records.terminals.filter((t) => t.project_id === project && t.state === 'running').map((t) => t.id);
  const layout = records.layouts.find((l) => l.id === project).tree;
  layout.tree = { id: 'source', tabs, active: terminal };
  layout.selected = 'source';
}

function samples(dir, root) {
  const svg = (body) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 220">' + body + '</svg>';
  const clock = svg(
    '<rect x="1" y="1" width="398" height="218" rx="12" fill="#111113" stroke="#33343a"/><circle cx="110" cy="110" r="64" fill="none" stroke="#7fb4f5" stroke-width="3"/><path d="M110 64v46l32 22" fill="none" stroke="#f2f2f3" stroke-width="4" stroke-linecap="round"/><g fill="#a3a4aa" font-family="system-ui"><text x="216" y="87" font-size="14">REHEARSAL</text><text x="212" y="135" font-size="40" fill="#f2f2f3">04:32</text></g>',
  );
  const mock =
    '<style>body{background:#111113;color:#f2f2f3;font:16px system-ui;padding:20px}small{color:#a3a4aa}strong{display:block;font-size:32px;margin:12px 0}.sample{color:#7fd3a0}</style><small>Rehearsal timer</small><strong>04:32</strong><span class="sample">Part sample</span>';
  fs.writeFileSync(path.join(dir, 'diagram.svg'), clock);
  fs.writeFileSync(path.join(dir, 'key.html'), mock);
  fs.copyFileSync(path.join(root, 'site/assets/apple-touch-icon.png'), path.join(dir, 'pixel.png'));
  fs.copyFileSync(path.join(root, 'scripts/fixtures/surface-motion.gif'), path.join(dir, 'pixel.gif'));
  const content = {
    'Before and after': [
      ['Before', '00:00', 'Ready'],
      ['After', '04:32', 'Running'],
    ],
    States: [
      ['Empty', '—', 'Add a rehearsal'],
      ['Loading', '•••', 'Reading the cue sheet'],
      ['Failed', 'Paused', 'Cue sheet unavailable'],
      ['Full', '04:32', 'Rehearsal running'],
    ],
    'Sizes and themes': [
      ['Narrow dark', '00:30', 'Next cue'],
      ['Wide light', '04:32', 'Rehearsal running'],
    ],
    Frames: [
      ['Menu bar', '04:32', 'Timer'],
      ['Status menu', 'Next cue', 'Stand by'],
      ['Banner', 'Rehearsal', 'Cue reached'],
      ['Window', '04:32', 'Rehearsal running'],
    ],
  };
  for (const [kind, rows] of Object.entries(content)) {
    const panels = rows.map(([name, count, status]) => ({
      name,
      frame: kind === 'Frames' ? name.toLowerCase() : 'window',
      html:
        '<style>body{padding:12px;background:' +
        (name === 'Wide light' ? '#eceef1;color:#111113' : '#111113;color:#eceef1') +
        ';font:13px system-ui}b{display:block;font-size:24px;margin:8px 0}</style><b>' +
        count +
        '</b>' +
        status,
    }));
    fs.writeFileSync(
      path.join(dir, kind + '.picture.json'),
      JSON.stringify({ kind: kind === 'Frames' ? 'Sizes and themes' : kind, panels }),
    );
  }
  // Quick Look's headless generator returns the same RTF thumbnail as the host.
  fs.writeFileSync(
    path.join(dir, 'note.rtf'),
    '{\\rtf1\\ansi{\\colortbl;\\red100\\green153\\blue204;}\\cf1\\fs48 Rehearsal notes\\par\\fs36 Start the timer when the curtain rises.}',
  );
  const pages = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 360 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  const stream =
    'BT /F1 24 Tf 24 142 Td (Rehearsal notes) Tj 0 -44 Td /F1 14 Tf (Start the timer when the curtain rises.) Tj ET';
  pages.push('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  pages.forEach((obj, i) => {
    offsets.push(pdf.length);
    pdf += i + 1 + ' 0 obj\n' + obj + '\nendobj\n';
  });
  const end = pdf.length;
  pdf +=
    'xref\n0 ' +
    offsets.length +
    '\n0000000000 65535 f \n' +
    offsets
      .slice(1)
      .map((o) => String(o).padStart(10, '0') + ' 00000 n \n')
      .join('') +
    'trailer\n<< /Size ' +
    offsets.length +
    ' /Root 1 0 R >>\nstartxref\n' +
    end +
    '\n%%EOF\n';
  fs.writeFileSync(path.join(dir, 'notes.pdf'), pdf);
  if (process.platform === 'darwin')
    execFileSync('qlmanage', ['-t', '-s', '500', '-o', dir, path.join(dir, 'note.rtf')], { stdio: 'pipe' });
}
module.exports = { arrange, samples };
