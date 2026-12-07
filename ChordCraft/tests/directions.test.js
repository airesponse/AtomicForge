import assert from 'node:assert/strict';
import test from 'node:test';
import {songDirections} from '../src/directions.js';

const opening={name:'Am',notes:[45,52,57,60],root:9,image:'opening crop',bars:1};
const held={name:'F',notes:[41,48,53,57],root:5,image:'held shape',bars:6};
const end={name:'G',notes:[43,50,55,59],root:7,image:'end shape',bars:1};
test('all 19 directions have playable diagrams in every major and minor key',()=>{
 assert.deepEqual(songDirections([],0,'Major'),[]);
 for(let tonic=0;tonic<12;tonic++)for(const mode of ['Major','Minor'])for(const capo of [0,7,12]){
  const ideas=songDirections([opening,held,end],tonic,mode,capo);
  assert.equal(ideas.length,19);
  assert.equal(new Set(ideas.map(i=>i.title)).size,19);
  for(const idea of ideas)for(const card of idea.cards){
   assert.ok(card.image&&card.notes.length);
   assert.ok(card.notes.every(n=>Number.isInteger(n)&&n>=0&&n<=127));
  }
 }
});
test('flow order, voicing, duration and key change the suggestions',()=>{
 const find=(flow,title,tonic=0)=>songDirections(flow,tonic,'Major').find(i=>i.title===title);
 const flow=[opening,held,end],title='Turn toward the last chord’s fourth';
 assert.deepEqual(find(flow,title).cards.map(c=>c.name),['G7','C','Cmaj7']);
 assert.equal(find([end,held,opening],title).cards[0].name,'A7');
 assert.equal(find(flow,'Answer the opening chord').cards.at(-1),opening);
 assert.equal(find(flow,'Build a refrain around a familiar shape').cards[0],held);
 assert.deepEqual(find(flow,'Aim a dominant at the chorus',2).cards.map(c=>c.name),['E7','A7','D']);
});
