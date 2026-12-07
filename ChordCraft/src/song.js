export const tuning = [40,45,50,55,59,64];
export const patterns = [
 ['pop','Pop / rock','D-DU-UDU'], ['down','Quarter notes','D-D-D-D-'],
 ['folk','Folk eighths','DUDUDUDU'], ['half','Half-time','D---D---'],
 ['off','Offbeat chops','-U-U-U-U'], ['country','Country shuffle','D-DUD-DU'],
 ['ballad','Ballad','D---D-DU'], ['island','Island strum','D-DU-U-U'],
 ['drive','Driving eighths','DDDDDDDD'], ['arpeggio','Arpeggiated','PPPPPPPP']
];
const openShapes = {C:[-1,3,2,0,1,0],D:[-1,-1,0,2,3,2],E:[0,2,2,1,0,0],G:[3,2,0,0,0,3],A:[-1,0,2,2,2,0],Am:[-1,0,2,2,1,0],Em:[0,2,2,0,0,0],Dm:[-1,-1,0,2,3,1]};
export function fingering(chord,shape,capo) {
 if (!capo && shape==='Open / cowboy' && openShapes[chord.name]) return openShapes[chord.name];
 const power=shape==='Power chord', triad=shape==='Triad', barre=shape==='Barre shape';
 const tones=power?[chord.root,(chord.root+7)%12]:chord.notes;
 const wanted=triad?Math.min(tones.length,4):power?3:6;
 let best=null, score=Infinity;
 for(let start=barre?1:0;start<=12;start++){
  for(let bass=0;bass<=6-Math.min(tones.length,wanted);bass++){
   const frets=Array(6).fill(-1);
   function visit(s,used,pcs,cost){
    if(s===6 || used===wanted){
     if(tones.every(pc=>pcs.includes(pc))){
      const value=cost+(wanted-used)*10+start*.8+bass*.3;
      if(value<score){best=frets.slice();score=value}
     }
     return;
    }
    for(let f=start;f<=Math.min(15,start+3);f++){
     const pc=(tuning[s]+capo+f)%12;
     if(!tones.includes(pc) || (!used && !triad && pc!==chord.root))continue;
     frets[s]=f;visit(s+1,used+1,[...pcs,pc],cost+(f-start)*.4);
     frets[s]=-1;
    }
    if(used)visit(s+1,used,pcs,cost+1);
   }
   visit(bass,0,[],0);
  }
 }
 return best;
}
export function diagram(frets,capo=0){
 const positive=frets.filter(f=>f>0), start=Math.max(1,Math.max(...positive)-3);
 const x=i=>27+i*20,y=i=>33+i*21;
 let svg='<svg xmlns="http://www.w3.org/2000/svg" width="160" height="143" viewBox="0 0 160 143"><rect width="160" height="143" rx="8" fill="#142119"/><g stroke="#9eae9f">';
 for(let i=0;i<6;i++)svg+=`<path d="M${x(i)} 33v84"/>`;
 for(let j=0;j<5;j++)svg+=`<path d="M27 ${y(j)}h100" stroke-width="${j===0&&start===1?3:1}"/>`;
 svg+='</g><g fill="#dbe7d4" font-family="sans-serif" font-size="12" text-anchor="middle">';
 frets.forEach((f,i)=>{svg+=f<=0?`<text x="${x(i)}" y="23">${f===0?'○':'×'}</text>`:`<circle cx="${x(i)}" cy="${y(f-start+.5)}" r="7" fill="#c5f36a"/>`});
 if(start>1)svg+=`<text x="12" y="48">${start}</text>`;
 svg+=`<text x="80" y="136">${capo?'Capo '+capo+' · relative frets':'E  A  D  G  B  e'}</text></g></svg>`;
 return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
}
export function makeCard(chord,bars,shape,capo,section){
 const frets=fingering(chord,shape,capo);
 if(!frets)return null;
 return {name:chord.name,bars,section,image:diagram(frets,capo),notes:frets.flatMap((f,i)=>f<0?[]:[tuning[i]+capo+f]),root:chord.root};
}
export function strokeEvents(line,bars,beat,feel){
 const step=beat/2,events=[];
 for(let i=0;i<bars*8;i++){
  const stroke=line[i%8];if(stroke==='-')continue;
  events.push({stroke,time:i*step+(feel==='Swing'&&i%2?step/3:0),accent:i%4===0?1:.83});
 }
 return events;
}
