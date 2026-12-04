// Arrange the fixture window captures from part-view-check.cjs by viewport and engine.
// Crop only the surrounding chrome and empty board. The ink samples use nearest-neighbour enlargement.
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const source = process.argv[2];
if (!source) throw Error('Pass the picture directory from part-view-check.cjs.');
const out = process.argv[3] || 'output/part-view';
fs.mkdirSync(out,{recursive:true});
const sheets = [
  ['Reading a part',['closed','detail']],
  ['The step and its description',['arrow','insert-step','change-step']],
  ['Writers and the sentence gutter',['selected-row','guide']],
  ['Adding and changing a decision',['divider','insert-row','change-row']],
  ['The dot ground at three zooms',['ink-0','ink-1','ink-2']],
  ['Writing on the Draw pane (left) and board (right)',['diamond','box','ellipse','text']],
  ['Pictures, packages and challenges',['part','package','challenge']],
  ['Project entries',['record','vision']],
];
const captions = {
  closed:'Flow and closed sections',detail:'Selected step',arrow:'Insertion arrow',
  'insert-step':'New step','change-step':'Change step','selected-row':'Selected decision',guide:'Sentence alignment',
  divider:'Insertion line','insert-row':'New decision','change-row':'Change decision',
  'ink-0':'Initial zoom','ink-1':'Zoom in','ink-2':'Zoom out',
  diamond:'Diamond',box:'Box',ellipse:'Ellipse',text:'Free label',part:'Part pictures',
  package:'Package',challenge:'Challenge',record:'Record',vision:'Vision'
};
function crop(width,state) {
  if(state.startsWith('ink')) return '172x172+0+0';
  if(['box','ellipse','diamond','text'].includes(state)) return width+'x345+0+214';
  if(['selected-row','guide','divider','insert-row','change-row'].includes(state))
    return width+'x'+(width===360?677:width===720?500:390)+'+0+'+(width===360?30:width===720?140:115);
  if(['closed','detail','arrow','insert-step','change-step'].includes(state))
    return width+'x'+(width===360?620:width===720?465:395)+'+0+44';
  if(state==='record' || state==='vision') return width+'x245+0+36';
  return width+'x'+(state==='part'?450:540)+'+0+36';
}
const work=fs.mkdtempSync(path.join(os.tmpdir(),'align52-part-sheets-'));
const magick=(...args)=>execFileSync('magick',args,{stdio:'inherit'});
const bg='#121317',fg='#e6e7eb',ink='#0a0a0b';
const col=440,pad=14;
const font=process.env.ALIGN52_SHEET_FONT || (process.platform==='darwin' ? '/System/Library/Fonts/Supplemental/Arial.ttf' : 'DejaVu-Sans');
try {
  for (const [index,[title,states]] of sheets.entries()) {
    const cell=index===4?202:index===5?218:index===0?390:284;
    const sheetWidth=col*3+pad*4;
    const sheetHeight=70+states.length*2*(cell+38)+8;
    const compose=['-size',sheetWidth+'x'+sheetHeight,'xc:'+bg,'-font',font,'-fill',fg,
      '-pointsize','22','-annotate','+14+30',title,'-pointsize','15'];
    let row=0;
    for(const state of states) for(const engine of ['chromium','webkit']) {
      let column=0;
      for(const width of [360,720,1180]) {
        const x=pad+(col+pad)*column++,y=66+row*(cell+38);
        const input=path.join(source,engine+'-'+width+'-'+state+'.png');
        const tile=path.join(work,'tile-'+row+'-'+width+'.png');
        const bound=input.replace(/\.png$/,'.crop');
        const rectangle=fs.existsSync(bound)?fs.readFileSync(bound,'utf8'):crop(width,state);
        if(index===5) {
          const field=kind=>path.join(source,engine+'-'+width+'-'+kind+'-'+state+'.png');
          magick(field('pad'),field('board'),'+append','-resize',col+'x'+cell,'-background',ink,'-gravity','center','-extent',col+'x'+cell,tile);
        } else magick(input,'-crop',rectangle,'+repage','-filter',state.startsWith('ink')?'point':'Lanczos',
          '-resize',col+'x'+cell,'-background',ink,'-gravity','center','-extent',col+'x'+cell,tile);
        compose.push(tile,'-geometry','+'+x+'+'+y,'-composite','-annotate','+'+x+'+'+(y-8),
          (engine==='webkit'?'WebKit':'Chromium')+'   '+width+' px    '+captions[state]);
      }
      row++;
    }
    const dest=path.join(out,'pv-surface-sheet-'+(index+1)+'.jpg');
    for(const q of [88,79,70,60,52]) {
      magick(...compose,'-strip','-quality',String(q),dest);
      if(fs.statSync(dest).size<300000) break;
    }
    if(fs.statSync(dest).size>=300000) throw Error('Picture exceeds 300 kB: '+dest);
  }
} finally {fs.rmSync(work,{recursive:true,force:true});}
