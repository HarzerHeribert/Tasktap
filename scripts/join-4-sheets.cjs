// Capture the Record filter with the same page driver as the state inventory.
// Each contact-sheet cell preserves the original screenshot's aspect ratio.
const { temporaryFolder } = require('./test-folder.cjs');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const { visit } = require('./state-pictures.cjs');
const { serve } = require('./motion-pages.cjs');
const root = path.resolve(__dirname,'..');
const out = path.join(root,'output/rebuild');
const sheets = [
  [
    ['challenge/signed-board','Haiku’s points on the part'],
    ['challenge/signed-open','The points from Haiku’s reading'],
    ['challenge/signed-resolved','Answer, reasons and Haiku’s finding from the trial'],
    ['settings-agents','The four agent roles'],
  ],[
    ['vision/empty','Starting an empty project'],
    ['vision','The four agreed vision lines'],
    ['board','Vision and the timer drawing on the board'],
    ['build','Packages in build order'],
    ['record','Project record by day'],
    ['join-4/decisions','Decisions in the record'],
  ],[
    ['join-4/board-paste-and-drop','Pasted text and link, two dropped drawings'],
    ['join-4/drag-over-part','A file over the part that will receive it'],
    ['join-4/refused-file','A refused file stays at the drop'],
    ['close-workspace','Closing a workspace with running terminals'],
  ],[
    ['part','The drawing on the part page'],
    ['part/failing','Reading a failed picture again'],
    ['package/failing','Retrying a package picture or its activity'],
    ['home/failing','Finding an unavailable folder'],
    ['list/failing','Reading the stages again'],
    ['draft','Taking a four-line draft'],
  ],[
    ['list/many-360','List at 360 px'],
    ['session/many-360','Session status at 360 px'],
    ['registry/many-360','File names at 360 px'],
    ['board/many-360','Opening on Purpose at 360 px'],
    ['preview','File actions and the agent’s question'],
    ['editor','Editing Purpose on its card'],
  ],[
    ['settings-thoughts','Tasks settings'],
    ['settings-terminal','Terminal settings'],
    ['settings-voice','Voice and its language chooser'],
    ['agent-menu','The agent picker from its key'],
    ['home','Project and attention rows'],
    ['project-details','Project details and outside changes'],
  ],[
    ['package-return','The returned package and its agreed picture'],
    ['result','The returned result and the agent’s question'],
    ['look','The path back from Look'],
    ['registry','Reviewing an outside edit'],
    ['terminal','A question beside the terminal'],
    ['send','Shortcut hints and the default action'],
  ],
];
async function run() {
  const server = await serve(path.join(root,'ui/dist'));
  const browser = await chromium.launch();
  const temp = temporaryFolder(path.join(os.tmpdir(),'align52-sheets-'));
  try {
    const dir = path.join(out,'join-4');
    fs.mkdirSync(dir,{recursive:true});
    const page = await visit(browser,server.url,'record','many');
    await page.getByRole('button',{name:'Decisions',exact:true}).click();
    await page.locator('.record-row').filter({hasText:'Keep the tempo'}).waitFor();
    await page.screenshot({path:path.join(dir,'decisions.png')});
    for (const [index,sheet] of sheets.entries()) {
      const cells = [];
      for (const [key,caption] of sheet) {
        const [screen,state='many'] = key.split('/');
        const file = key.startsWith('challenge/signed-') || screen==='join-4' ?
          path.join(out,key+'.png') : path.join(out,'states',screen,(state.includes('-')?state:state+'-1280')+'.png');
        const cell = path.join(temp,'cell-'+cells.length+'.jpg');
        execFileSync('magick',[file,'-resize','1280x800>','-background','#19191c','-gravity','center','-extent','1304x818',
          '-gravity','north','-extent','1304x878','-font','/System/Library/Fonts/Supplemental/Arial.ttf',
          '-pointsize','24','-fill','#e4e4e5','-gravity','southwest','-annotate','+16+18',caption,cell]);
        cells.push(cell);
      }
      execFileSync('magick',['montage',...cells,'-tile','2x','-geometry','+0+0','-quality','90',path.join(out,'join-4-sheet-'+(index+1)+'.jpg')]);
    }
  } finally {await browser.close();await server.close();fs.rmSync(temp,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1});
