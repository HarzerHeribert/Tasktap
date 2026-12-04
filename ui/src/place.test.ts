import test from 'node:test';
import assert from 'node:assert/strict';
import { rows } from './place.ts';
test('a destination is an open folder',()=>{
  const open=[{id:'book',name:'Book',kind:'folder'},{id:'scratch',name:'Scratch',kind:'scratch'}];
  assert.deepEqual(rows({open}).map(r=>r.to),['book','add']);
});
