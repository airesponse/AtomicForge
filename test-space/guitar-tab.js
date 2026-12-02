(function(root){
'use strict';
const tuning=[40,45,50,55,59,64];

function fingerAttack(notes,previous,ringing,slot){
  let best=[],bestScore=-Infinity;
  function assign(index,used,positions,score,low,high){
    if(index===notes.length){
      if(score>bestScore){bestScore=score;best=positions.slice()}
      return;
    }
    const note=notes[index];
    for(let string=0;string<6;string++){
      const fret=note.pitch-tuning[string];
      if(used&(1<<string)||fret<0||fret>22)continue;
      const lowest=fret?Math.min(low,fret):low;
      const highest=Math.max(high,fret);
      if(highest-lowest>5)continue;
      const move=fret&&previous?Math.abs(fret-previous):0;
      const cost=fret*.025+move*.09+(ringing[string]>slot?1.2:0);
      positions.push({...note,string,fret});
      assign(index+1,used|(1<<string),positions,score+5+note.strength-cost,lowest,highest);
      positions.pop();
    }
    assign(index+1,used,positions,score,low,high);
  }
  assign(0,0,[],0,Infinity,0);
  return best;
}

function makeRows(song,notes){
  const bars=song.bars.map(bar=>({number:bar.i+1,start:bar.t0,end:Math.min(bar.t1,song.duration)}))
    .filter(bar=>bar.end>bar.start);
  if(!bars.length)bars.push({name:'Recording',start:0,end:song.duration});
  if(bars[0].start>.035)bars.unshift({name:'Pickup',start:0,end:bars[0].start});
  if(song.duration-bars.at(-1).end>.035)bars.push({name:'Outro',start:bars.at(-1).end,end:song.duration});
  const slots=song.beatsPerBar*4;
  const attacks=bars.map(()=>new Map());
  let barIndex=0;
  const sorted=notes.filter(note=>Number.isInteger(note.pitchMidi)&&note.pitchMidi>=40&&note.pitchMidi<=86&&
      Number.isFinite(note.startTimeSeconds)&&note.durationSeconds>=.045)
    .sort((a,b)=>a.startTimeSeconds-b.startTimeSeconds);
  for(const note of sorted){
    const time=note.startTimeSeconds;
    while(barIndex+1<bars.length&&time>=bars[barIndex].end)barIndex++;
    const bar=bars[barIndex];
    if(time>=bar.end)continue;
    const span=bar.end-bar.start;
    const slot=Math.min(slots-1,Math.max(0,Math.round((time-bar.start)/span*slots)));
    const group=attacks[barIndex].get(slot)||new Map();
    const event={pitch:note.pitchMidi,strength:note.amplitude||0,
      duration:Math.min(slots-slot,Math.max(.5,note.durationSeconds/span*slots))};
    if(!group.has(event.pitch)||group.get(event.pitch).strength<event.strength)group.set(event.pitch,event);
    attacks[barIndex].set(slot,group);
  }
  let previous=0;
  const ringing=new Float64Array(6);
  for(let index=0;index<bars.length;index++){
    const bar=bars[index];
    bar.positions=[];
    for(const [slot,group] of [...attacks[index]].sort((a,b)=>a[0]-b[0])){
      const candidates=[...group.values()].sort((a,b)=>b.strength-a.strength).slice(0,6);
      const absolute=index*slots+slot;
      const positions=fingerAttack(candidates,previous,ringing,absolute);
      const fretted=positions.filter(position=>position.fret);
      if(fretted.length)previous=Math.min(...fretted.map(position=>position.fret));
      for(const position of positions){
        ringing[position.string]=absolute+position.duration;
        bar.positions.push({...position,slot});
      }
    }
  }
  if(!bars.some(bar=>bar.positions.length))return [];
  const rows=[];
  for(let i=0;i<bars.length;i+=2)rows.push(bars.slice(i,i+2));
  return rows;
}

root.FakeGuitarTab={makeRows};
})(globalThis);
