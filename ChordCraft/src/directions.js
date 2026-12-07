import {makeCard} from './song.js';

const names=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const intervals={'':[0,4,7],m:[0,3,7],'7':[0,4,7,10],maj7:[0,4,7,11],m7:[0,3,7,10],sus4:[0,5,7],dim:[0,3,6],'m7♭5':[0,3,6,10]};
const pitchClasses=notes=>new Set(notes.map(n=>n%12));
function shared(a,b){return [...pitchClasses(a)].filter(pc=>pitchClasses(b).has(pc))}
function rootOf(card){
 const match=card.name?.match(/^([A-G])([♭♯#b]?)(?=$|m|maj|dim|aug|sus|add|[0-9°+ /])/);
 if(!match)return card.root;
 const natural={C:0,D:2,E:4,F:5,G:7,A:9,B:11}[match[1]];
 return (natural+({b:-1,'♭':-1,'#':1,'♯':1,'':0}[match[2]])+12)%12;
}

export function songDirections(flow,tonic,mode,capo=0){
 if(!flow.length)return [];
 const minor=mode==='Minor',last=flow.at(-1),first=flow[0];
 const before=flow.at(-2)||first;
 const cache=new Map();
 function chord(root,quality=''){
  root=(root+24)%12;
  const name=names[root]+quality;
  if(!cache.has(name)){
   const tones=intervals[quality].map(n=>(root+n)%12);
   cache.set(name,makeCard({root,notes:tones,name},1,'Open / cowboy',capo,''));
  }
  return cache.get(name);
 }
 const at=(step,q)=>chord(tonic+step,q);
 const home=at(0,minor?'m':''),sub=at(5,minor?'m':''),dom=at(7,'7');
 const relative=minor?at(3):at(9,'m');
 const scale=minor?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11];
 const qualities=minor?['m','dim','','m','m','','']:['','m','m','','','m','dim'];
 const diatonic=scale.map((n,i)=>at(n,qualities[i]));
 const neighbor=diatonic.filter(c=>rootOf(c)!==rootOf(last)&&c.root!==sub.root).sort((a,b)=>shared(last.notes,b.notes).length-shared(last.notes,a.notes).length)[0];
 const target=rootOf(first),destination=chord(rootOf(last)+5);
 const ideas=[];
 function add(title,section,cards,explain){
  const common=shared(last.notes,cards[0].notes);
  const score=common.length+(rootOf(cards[0])===rootOf(last)?-2:0);
  ideas.push({title,section,cards,explain,common:common.map(pc=>names[pc]),score});
 }
 add('Borrow the parallel fourth','Chorus',[at(5),at(5,'m'),home],
  'Keep the same bass for the first two bars. Let the major third fall a semitone, then land the hook on the tonic.');
 add('Take the backdoor home','Chorus',[at(5,'m7'),at(10,'7'),at(0,'maj7')],
  'Use the minor subdominant and flat-seven dominant for a softer arrival on a major tonic. Hold the last chord under the chorus title.');
 add('Aim a dominant at the chorus','Chorus',[at(2,'7'),dom,home],
  `The first dominant points to ${names[(tonic+7)%12]}. Let the second dominant build for a bar before the chorus lands on ${home.name}.`);
 add('Open on the relative key','Chorus',[chord(relative.root+7,'7'),relative,chord(relative.root+5,minor?'':'m'),relative],
  `Treat ${relative.name} as home for four bars. Its own dominant announces the change before the chorus melody enters.`);
 add('Widen the hook with fifths','Chorus',[at(10),at(5),at(0)],
  'Move from flat VII through IV to a major tonic. Try the same short vocal hook on all three chords and stretch its last note.');
 add('Delay the chorus landing','Chorus',[at(7,'sus4'),dom,home],
  'Hold the suspended fourth over the dominant, then drop it to the third. Save the tonic for the strongest lyric.');
 add('Turn toward the last chord’s fourth','Continuation',[chord(rootOf(last),'7'),destination,chord(destination.root,'maj7')],
  `Turn the root of ${last.name} into a dominant seventh. Resolve to ${destination.name}, then soften the arrival with its major seventh.`);
 add('Find a harmonic neighbour','Continuation',[neighbor,sub,dom],
  `Start on ${neighbor.name}, chosen for its shared pitches with the ending. Move through the subdominant and leave the phrase open on the dominant.`);
 add('Answer the opening chord','Continuation',[chord(target+2,'m7'),chord(target+7,'7'),first],
  `Use a local ii–V to lead directly back to your opening ${first.name} voicing. This can join the end of a verse to its repeat.`);
 add('Reuse the penultimate shape','Continuation',[before,chord(rootOf(last)+7,'7'),last],
  `Recall ${before.name}, then insert the dominant of ${last.name} before returning to its original diagram. Try answering the last lyric over this phrase.`);
 add('Sidestep the expected ending','Continuation',[dom,minor?at(8):at(9,'m'),sub],
  'Resolve the dominant deceptively onto degree six. The bass steps upward and gives the verse room for one more line.');
 add('Approach home from a semitone above','Continuation',[at(2,minor?'m7♭5':'m7'),at(1,'7'),home],
  'Replace the usual dominant with its tritone substitute. Let the bass descend by semitones into the tonic.');
 add('Change mode on the same root','Bridge',[at(0,minor?'':'m'),at(minor?9:8,minor?'m':''),at(minor?5:10),dom],
  `Open the bridge on the parallel ${minor?'major':'minor'} tonic. Introduce its contrasting third in the melody before the dominant leads back.`);
 add('Move the motif up a minor third','Bridge',[chord(rootOf(last)+3),chord(rootOf(last)+8),chord(rootOf(last)+7,'7'),last],
  `Transpose a short motif up three semitones for the first chord. Bring it back down over the dominant that leads into ${last.name}.`);
 add('Brighten the fourth degree','Bridge',[at(0,'m'),at(5),at(0,'m7')],
  'Alternate a minor tonic and a major IV for a Dorian bridge. Feature the raised sixth over IV, then keep it in mind as the riff returns.');
 add('Lean into the flat second','Bridge',[at(1),dom,home],
  'Start with the Neapolitan colour of flat II. Move to the dominant, then release the tension on the tonic.');
 add('Walk down through the minor key','Bridge',[at(0,'m'),at(10),at(8),dom],
  'Let the bass descend through i, flat VII and flat VI. Repeat a melodic rhythm over the descent and hold the dominant for the return.');
 add('Build a chain of dominants','Bridge',[at(9,'7'),at(2,'7'),dom,home],
  'Each dominant points a fifth down to the next root. Shorten the lyric phrases along the chain, then leave space at the tonic.');
 // Bring back a familiar voicing from anywhere in the arrangement, weighted by
 // its written duration. Its original diagram can be a Fretboard Art capture.
 const weights=new Map();
 for(const card of flow){
  const identity=[...pitchClasses(card.notes)].sort((a,b)=>a-b).join(',');
  const previous=weights.get(identity);
  weights.set(identity,{card,bars:(previous?.bars||0)+(card.bars||1)});
 }
 const anchor=[...weights.values()].sort((a,b)=>b.bars-a.bars)[0].card;
 add('Build a refrain around a familiar shape','Chorus',[anchor,chord(rootOf(anchor)+5),chord(rootOf(anchor)+7,'7'),anchor],
  `Your flow already spends time on the pitches in ${anchor.name}. Put the title on that familiar voicing, then bring it back after a short IV–V answer.`);
 return ideas.sort((a,b)=>b.score-a.score);
}
