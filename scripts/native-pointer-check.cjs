// A separate command check, after the uninterrupted first-run movie and draw-back.
// The agent calls the real CLI. The observer follows each pointer, checks the opened
// surface, and acknowledges it in the disposable folder so that none is overwritten.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
module.exports = async ({app,ask,until,fixture}) => {
  const project = await ask('__ws.ui.view');
  const rpc = app.rpc;
  const plan = await rpc('plan.read',{project_id:project});
  const part = plan.items.map(i=>i.element).find(e=>e.body.kind==='part' && e.pictures.length);
  assert.ok(part,'The movie produced an agreed picture');
  const pkg = {key:'package/pointer-check',name:'Check pointer destinations',text:'Visit the destinations in this project.',
    body:{kind:'package',part:part.key,package:{state:'draft',not_handling:[],cleared_first:[],pieces_to_reuse:[],depends_on:[]}},pictures:[]};
  await rpc('plan.change',{project_id:project,if_rev:plan.rev,edit:{kind:'write',after:null,element:pkg}});
  const places = [
    [part.key,'[data-board-key="'+part.key+'"].selected'],[part.pictures[0].file,'.project-page [data-picture]'],
    [pkg.key,'.package-detail'],['look','.part-heading h1[aria-label="Look"]'],['registry','.part-heading h1[aria-label="Code registry"]'],
    ['pad','.scratch-pad .pad-question'],['settings/models','#set-tab-models[aria-selected=true]'],['result','.result-pane']
  ];
  const task = 'Verify the Tasktap pointer CLI in this disposable project. For each destination below, in order, call tasktap project point with that destination and --says "Visit N", replacing N with its 1-based number. After each call, wait for file pointer-followed-N in this directory before pointing again. You may use a shell loop. Then finish. Destinations in order: '+places.map(p=>p[0]).join(', ')+'.';
  // Use the same model choice as the first run. No fake pointer is put on the device.
  const agent = process.argv[2];
  if (fixture) fs.writeFileSync(path.join(app.project,'pointer-destinations.json'),JSON.stringify(places.map(([place])=>place)));
  else await rpc('thought.capture',{id:await ask('__ws.uuid7()'),project_id:project,source:'typed',strokes:[],text:task,agent});
  for (let i=0;i<places.length;i++) {
    const [target,selector] = places[i], sentence='Visit '+(i+1);
    await until('[...__ws.records.sessions.values()].some(s=>s.pointer?.says === '+JSON.stringify(sentence)+')',110,sentence);
    const pointer = await ask('[...__ws.records.sessions.values()].find(s=>s.pointer?.says === '+JSON.stringify(sentence)+').pointer');
    assert.ok(pointer.place === target || pointer.place === 'picture/'+target || target==='result' && pointer.place.startsWith('result:'));
    await ask('[...document.querySelectorAll(".tree .project-pointer")].find(b=>b.title==='+JSON.stringify(sentence)+').click()');
    try {
      await until('!![...document.querySelectorAll('+JSON.stringify(selector)+')].find(node=>node.offsetWidth)',10,'Follow '+target);
    } catch (error) {
      console.error('Destination view',await ask('document.querySelector(".project-page")?.innerText ?? [...document.querySelectorAll(".pane .tabw.on")].map(e=>e.innerText)'));
      throw error;
    }
    const mark = path.join(app.project,'pointer-followed-'+(i+1));
    if (target.startsWith('settings/')) await ask("__ws.dismiss()");
    fs.writeFileSync(mark,'followed\n');
    console.log('Pointer followed',target);
  }
};
