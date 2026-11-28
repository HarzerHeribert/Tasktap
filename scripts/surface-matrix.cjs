// Check places that exist independently of the plan using dedicated page windows.
// Other inventory entries come from the start, picture, and full project checks.
const assert = require('node:assert/strict');
const path = require('node:path');
const {open,serve,scene} = require('./motion-pages.cjs');
const inventory = require('./surface-inventory.cjs');
const sample = require('../core/proto/samples/reply-plan.read.json').ok;

async function main() {
  const legacy = !!process.env.TASKTAP_SURFACE_DIST;
  const server = await serve(process.env.TASKTAP_SURFACE_DIST || path.join(__dirname,'../ui/dist'));
  const browser = await require('./check-browser.cjs').launch();
  try {
    for (const state of ['empty','draft','full']) {
      const records = scene('busy');
      const id = records.ids.projects.cuegrid;
      const project = records.projects.find(p => p.id === id);
      project.name = 'Tea card';
      project.folder = '/fixture/Tea card';
      const part = structuredClone(sample.items.find(item=>item.element.body.kind==='part').element);
      const written = {...part,author:{kind:'agent',agent:'codex'}};
      const plan = {...sample,project_id:id,items:state==='full' ? sample.items : state==='draft'?[{element:written,source:'parts.md',digest:''}]:[]};
      for (const place of ['pad','look','registry']) {
        // Look and the registry had no dedicated routes in package 14.
        if (legacy && place !== 'pad') continue;
        const page = await open(browser,{label:'workspace',records,url:server.url,viewport:{width:1200,height:760},
          query:'?project='+id+'&tab='+(place==='pad'?'draw':'project&focus=review:'+id+'/'+place),
          projectFixture:(name,args)=>{
            if (name==='plan.read') return args.since==null ? plan : new Promise(()=>{});
            if (name==='registry.watch') return args.since==null ? '1' : new Promise(()=>{});
            if (name==='registry.read') return {entries:[],next:null,no_part_yet:0};
            if (name==='plan.start') return {readme:null,sources:0,folders:[]};
            if (name==='package.activity') return {runs:[],checks:[],messages:[],choose_reviewer:false};
            return null;
          }});
        if(place==='pad') await page.getByLabel('Drawing canvas',{exact:true}).waitFor();
        else await page.getByRole('heading',{name:place==='look'?'Look':'Code registry',exact:true}).waitFor();
        if (place==='registry') assert.equal(await page.locator('.registry').count(),0);
        if (place==='look' && state !== 'full') assert.deepEqual(await page.locator('.project-page button:visible').allTextContents(), ['Tea card','escBoard']);
        await inventory(page,state+'-'+place);
        await page.context().close();
      }
    }
  } finally {await browser.close();server.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
