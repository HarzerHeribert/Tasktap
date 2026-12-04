// Capture the two interactive repairs and present the state inventory and reviewed film frames at reading size.
const { temporaryFolder } = require('./test-folder.cjs');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { serve } = require('./motion-pages.cjs');
const { visit } = require('./state-pictures.cjs');
const { specimen } = require('./craft-motion.cjs');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'output/rebuild');
const state = (screen, kind = 'many') => path.join(out,'states',screen,kind+'-1280.png');

async function main() {
  const tmp = temporaryFolder(path.join(os.tmpdir(),'align52-join5-sheets-'));
  const local = name => path.join(tmp, name+'.png');
  const server = await serve(path.join(root,'ui/dist'));
  const browser = await chromium.launch();
  const sample = await specimen();
  try {
    const board = await visit(browser, server.url, 'board', 'many');
    await board.locator('.board-fit').click();
    await board.locator('.tool-tray [data-tool=decision]').hover();
    const tip = board.getByRole('tooltip');
    await tip.waitFor();
    await board.waitForTimeout(350);
    const box = await tip.boundingBox(), paper = await board.locator('.project-board').boundingBox();
    assert.ok(box.x + box.width <= paper.x && box.y + box.height <= paper.y + paper.height + 1, JSON.stringify({box,paper}));
    assert.equal(await tip.locator('p').count(),0);
    await board.screenshot({path:local('example')});
    await board.locator('[data-element=purpose] .board-card').click();
    await tip.waitFor({state:'detached'});
    const commands = board.locator('.board-actions');
    await commands.getByRole('button',{name:'New part'}).waitFor();
    const row = await commands.boundingBox(), view = await board.locator('.project-board').boundingBox();
    assert.ok(row.y >= view.y + view.height - 1);
    await board.locator('.board-fit').click();
    await board.screenshot({path:local('keys')});

    const drop = await visit(browser,server.url,'board','many');
    const receiver = drop.locator('.part-card').first();
    const location = await receiver.boundingBox();
    const file = await drop.evaluateHandle(() => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([''], 'Unsupported.zip', {type:'application/zip'}));
      return transfer;
    });
    const drag = {dataTransfer:file,clientX:location.x+location.width/2,clientY:location.y+location.height/2};
    await receiver.dispatchEvent('dragover',drag);
    await drop.locator('[data-sign=drop-target]').waitFor();
    await drop.screenshot({path:local('drop-target')});
    await receiver.dispatchEvent('drop',drag);
    await drop.locator('.board-transfer [data-sign=refused]').waitFor();
    await drop.screenshot({path:local('drop-refused')});

    const list = await visit(browser,server.url,'list','many');
    const stage = list.locator('th[data-column=Drawn]');
    await stage.getByRole('button').click();
    await stage.getByRole('button').click();
    assert.equal(await stage.getAttribute('aria-sort'), 'descending');
    await list.screenshot({path:local('list')});

    const part = await visit(browser,server.url,'part','many');
    const resolution = part.locator('.challenge-result').first();
    await resolution.click();
    assert.equal(await part.locator('.challenge-detail p').last().innerText(),await resolution.innerText());
    await part.screenshot({path:local('answer')});
    const popup = await visit(browser,server.url,'board','many');
    await popup.evaluate(() => {
      document.documentElement.dataset.effects='full';
      __ws.command('new-task');
    });
    await popup.getByRole('menu',{name:'New session'}).waitFor();
    await popup.evaluate(() => {
      const sheet=document.querySelector('#session-menu');
      for(const a of sheet.getAnimations({subtree:true})) { a.pause(); a.currentTime=80; }
    });
    await popup.screenshot({path:local('popup-in')});
    await popup.evaluate(()=>document.querySelector('#session-menu').getAnimations({subtree:true}).forEach(a=>a.finish()));
    await popup.waitForTimeout(500);
    await popup.screenshot({path:local('popup-rest')});
    const refused = await browser.newPage({viewport:{width:1280,height:760},deviceScaleFactor:3});
    await refused.goto(sample.url);
    await refused.waitForFunction(()=>window.craft);
    await refused.evaluate(()=>craft('refused'));
    await refused.locator('input').evaluate(field => {
      for (const animation of field.getAnimations()) { animation.pause(); animation.currentTime = 60; }
    });
    await refused.locator('main').screenshot({path:local('refused-moving')});
    await refused.locator('input').evaluate(field => field.getAnimations().forEach(a=>a.finish()));
    await refused.locator('main').screenshot({path:local('refused-rest')});

    const film = (name, at, ext = 'webm', scale) => {
      const file = local(name + '-' + at);
      const resize = scale ? ['-vf','scale=' + scale + ':-1'] : [];
      execFileSync('ffmpeg',['-v','error','-y','-ss',String(at),'-i',path.join(out,'motion',name+'.'+ext),...resize,'-frames:v','1',file]);
      assert.ok(fs.existsSync(file), name + ' has a frame at ' + at + ' s');
      return file;
    };
    const sheets = [
      [[state('board'),'The board and its tray at rest'],[local('example'),'Decision plays beside the cards'],
       [local('keys'),'The selected Vision card and its action keys'],[state('vision'),'The four agreed Vision lines']],
      [[film('tray-agent',1.60),'Light travelling from Flow to Tea picker'],[film('prism-challenge',0.82),'A challenge reaches Steep timer'],
       [state('part'),'The agreed picture and its challenges'],[local('answer'),'A press opens the full resolution']],
      [[state('build'),'Build order, agent and state'],[state('record'),'The project Record, by day'],
       [local('list'),'The List reads the five stage facts for each part'],[state('part','failing'),'The failed picture takes one line above its caption']],
      [[local('popup-in'),'New session opening'],[local('popup-rest'),'New session ready'],
       [local('drop-target'),'The part under a dropped file'],[local('drop-refused'),'The board refuses the file at the drop'],
       [local('refused-moving'),'Refused field at its furthest left, enlarged 3×'],[local('refused-rest'),'The complete placeholder and its reason at rest, enlarged 3×']],
      [[film('prism-drop',0.6),'Steep timer springs back at the drop'],[film('prism-drop',1.65),'The saved card at rest'],
       [film('prism-built',0.62,'webm',880),'Built lights the fifth stage bar, enlarged 2×'],[film('prism-kept',0.72,'webm',880),'Kept draws the check, enlarged 2×'],
       [film('prism-keep-result',1.03,'mp4'),'The returned project key is kept in the Mac window'],[film('prism-lamp',3.2),'The Look drawing leans under the pointer']],
    ];
    for(const [i,entries] of sheets.entries()) {
      const cells = entries.map(([src,title],j)=>{
        const cell=path.join(tmp,'cell-'+j+'.jpg');
        execFileSync('magick',[src,'-resize','1280x800>','-background','#101012','-gravity','center','-extent','1304x816',
          '-gravity','north','-extent','1304x874','-font','/System/Library/Fonts/Supplemental/Arial.ttf',
          '-pointsize','24','-fill','#e4e4e5','-gravity','southwest','-annotate','+14+16',title,cell]);
        return cell;
      });
      execFileSync('magick',['montage',...cells,'-tile','2x','-geometry','+0+0','-quality','91',path.join(out,'join-5-sheet-'+(i+1)+'.jpg')]);
    }
  } finally {
    await browser.close(); await server.close(); await sample.close();
    fs.rmSync(tmp,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
