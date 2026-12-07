import React,{useMemo,useState} from 'react';
import {songDirections} from './directions.js';

export default function SongDirections({flow,tonic,keyLabel,mode,capo,section,append,preview,active,stop}){
 const [filter,setFilter]=useState('All'),[expanded,setExpanded]=useState(false);
 const harmony=useMemo(()=>flow.filter(c=>c.notes?.length),[flow]);
 const ideas=useMemo(()=>songDirections(harmony,tonic,mode,capo),[harmony,tonic,mode,capo]);
 const matches=ideas.filter(i=>filter==='All'||i.section===filter);
 const visible=expanded?matches:matches.slice(0,6);
 return <section className="flow-panel directions"><h2>Where could the song go next?</h2>
 {!harmony.length?<p>Add a voiced chord to Song flow to explore possible continuations, choruses and bridges.</p>:<>
 <p>Following <strong>{harmony.slice(-4).map(c=>c.name).join(' → ')}</strong> in {keyLabel} {mode.toLowerCase()}. Preview starts with your last sounding chord.</p>
 <div className="flow-controls" aria-label="Filter songwriting ideas">{['All','Continuation','Chorus','Bridge'].map(f=><button key={f} aria-pressed={f===filter} onClick={()=>{setFilter(f);setExpanded(false)}}>{f} ({ideas.filter(i=>f==='All'||i.section===f).length})</button>)}</div>
 <div className="direction-grid">{visible.map(idea=>{
  const destination=idea.section==='Continuation'?(flow.at(-1).section||section||'Verse'):idea.section;
  const cards=idea.cards.map(c=>({...c,section:destination,bars:1}));
  return <article key={idea.title}><small>{idea.section}</small><h3>{idea.title}</h3>
   <strong>{cards.map(c=>c.name).join(' → ')}</strong><p>{idea.explain}</p>{idea.common.length>0&&<small>Shared with {harmony.at(-1).name} · {idea.common.join(' · ')}</small>}
   <div className="flow-tools"><button onClick={()=>active===idea.title?stop():preview(idea.title,[{...harmony.at(-1),bars:1},...cards])}>{active===idea.title?'Stop preview':'Preview'}</button>
   <button onClick={()=>append(cards)}>Add to {destination}</button></div>
  </article>;
 })}</div>
 {matches.length>6&&<button aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'Show fewer ideas':`Show all ${matches.length} ideas`}</button>}
 </>}</section>;
}
