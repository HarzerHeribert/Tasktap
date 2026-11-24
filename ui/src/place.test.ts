import test from 'node:test';
import assert from 'node:assert/strict';
import { rows } from './place.ts';
test('a destination is an open folder or For later',()=>{
  const open=[{id:'book',name:'Book',kind:'folder'},{id:'scratch',name:'Scratch',kind:'scratch'}];
  assert.deepEqual(rows({open,moving:false}).map(r=>r.to),['book','add','later']);
  assert.deepEqual(rows({open,moving:true}).map(r=>r.to),['book','add']);
});
