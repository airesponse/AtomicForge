import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCard,patterns,strokeEvents} from '../src/song.js';
test('all chord colours retain their requested notes in every key and capo position',()=>{
 for(let root=0;root<12;root++)for(const intervals of [[0,4,7],[0,3,7],[0,3,6],[0,4,8],[0,4,7,10],[0,4,7,11],[0,3,7,10],[0,2,7],[0,5,7],[0,4,7,2]]){
  const chord={root,notes:intervals.map(n=>(root+n)%12),name:'Test'};
  for(const shape of ['Open / cowboy','Triad','Barre shape','Power chord'])for(let capo=0;capo<=12;capo++){
   const c=makeCard(chord,2,shape,capo,'Verse');
   const expected=shape==='Power chord'?[root,(root+7)%12]:chord.notes;
   assert.deepEqual(new Set(c.notes.map(n=>n%12)),new Set(expected));
  }
 }
});
test('all factory patterns repeat at the bar line and rests schedule no attacks',()=>{
 for(const [,,line] of patterns){
  const one=strokeEvents(line,1,.5),two=strokeEvents(line,2,.5);
  assert.equal(one.length,line.replaceAll('-','').length);
  assert.deepEqual(two.slice(one.length),one.map(e=>({...e,time:e.time+2})));
 }
 assert.deepEqual(strokeEvents('--------',8,.5),[]);
});
