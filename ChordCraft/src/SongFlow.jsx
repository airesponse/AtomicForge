import React,{useRef} from 'react';

export function SongFlow({cards,setCards,addSection,section,setSection,play,playing,download,print}){
 const drag=useRef(null);
 function patch(id,values){setCards(list=>list.map(c=>c.id===id?{...c,...values}:c))}
 function move(id,target){
  if(id===target)return;
  setCards(list=>{
   const i=list.findIndex(c=>c.id===id),j=list.findIndex(c=>c.id===target);
   if(i<0||j<0)return list;
   const next=list.slice();next.splice(j,0,...next.splice(i,1));return next;
  });
 }
 return <section className="flow-panel" aria-label="Song flow"><div className="flow-controls"><h2>Song flow</h2>
 <label>Section <input value={section} onChange={e=>setSection(e.target.value)} maxLength={40}/></label>
 <button onClick={addSection}>Add progression</button></div>
 <p>Add a chord from the builder, or use Capture area in Fretboard Art and choose Add to ChordCraft on the captured image. Drag a diagram to change the order.</p>
 <div className="flow-grid">{cards.map((card,i)=><article key={card.id} data-flow-id={card.id} className={'flow-card '+(card.image.startsWith('data:image/jpeg')?'wide':'')}
 onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();move(drag.current,card.id);drag.current=null}}>
 {(!i||cards[i-1].section!==card.section)&&<strong className="section-tag">{card.section}</strong>}
 <img src={card.image} alt={card.name+' fretboard'} draggable onDragStart={e=>{drag.current=card.id;e.dataTransfer.setData('text/plain',card.id)}} onDragEnd={()=>drag.current=null}
 onPointerDown={e=>{if(e.pointerType==='mouse')return;drag.current=card.id;e.target.setPointerCapture(e.pointerId)}}
 onPointerUp={e=>{if(e.pointerType==='mouse')return;const to=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-flow-id]');if(to)move(drag.current,to.dataset.flowId);drag.current=null}}/>
 <label>Chord <input value={card.name} maxLength={48} onChange={e=>patch(card.id,{name:e.target.value})}/></label>
 <label>Section <input value={card.section} maxLength={40} onChange={e=>patch(card.id,{section:e.target.value})}/></label>
 <label>Bars <select value={card.bars} onChange={e=>patch(card.id,{bars:+e.target.value})}>{Array.from({length:8},(_,j)=><option key={j}>{j+1}</option>)}</select></label>
 <div className="flow-tools"><button aria-label={'Move '+card.name+' earlier'} disabled={!i} onClick={()=>move(card.id,cards[i-1].id)}>←</button>
 <button aria-label={'Move '+card.name+' later'} disabled={i===cards.length-1} onClick={()=>move(card.id,cards[i+1].id)}>→</button>
 <button onClick={()=>setCards(list=>list.flatMap(c=>c.id===card.id?[c,{...c,id:crypto.randomUUID()}]:[c]))}>Copy</button>
 <button onClick={()=>setCards(list=>list.filter(c=>c.id!==card.id))}>Remove</button></div></article>)}</div>
 <div className="flow-controls"><button disabled={!cards.length} onClick={play}>{playing?'Stop':'Play song'}</button><button disabled={!cards.length} onClick={download}>Download song PDF</button><button disabled={!cards.length} onClick={print}>Print song</button></div></section>
}

export function Sheet({title,meta,cards}){
 return <div className="print-sheet"><h1>{title}</h1><p>{meta}</p>{cards.map((c,i)=><div className="sheet-row" key={i}>{(!i||c.section!==cards[i-1].section)&&<h2>{c.section}</h2>}<b>{i+1}. {c.name} · {c.bars} {c.bars===1?'bar':'bars'}</b><img src={c.image} alt={c.name}/></div>)}</div>
}
