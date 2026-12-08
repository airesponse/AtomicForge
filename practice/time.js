'use strict';
const speed=el('speed');
const nativeRates=Array.from({length:26},(_,i)=>25+i*5);
function showRates(values){
  speed.replaceChildren(...values.map(pct=>new Option(pct+'%',pct)));
  speed.value='100';
}
showRates(nativeRates);
let audio=document.createElement('audio'),source=null,url='',phase='stopped',timer,serial=0,loadId=0,midi,learning=false;
let initialized=false;
const phaseText=t=>el('status').textContent=t;
const stamps=t=>Math.floor(t/60)+':'+(t%60).toFixed(2).padStart(5,'0');
function ready(){return initialized&&Number.isFinite(audio.duration)&&audio.duration>.12}
function limits(){return [Number(el('a').value),Number(el('b').value)]}
function stop(){serial++;clearTimeout(timer);audio.pause();phase='stopped';el('play').textContent='Play'}
function setRate(pct){
  if(audio.rates?.length){
    const rates=audio.rates.map(rate=>Math.round(rate*100));
    pct=rates.find(rate=>rate>=pct)??rates[rates.length-1]??100;
  }else pct=Math.min(150,Math.round(pct));
  if(![...speed.options].some(o=>Number(o.value)===pct))speed.add(new Option(pct+'%',pct));
  speed.value=String(pct);audio.playbackRate=pct/100;
}
speed.onchange=()=>setRate(Number(speed.value));
const track=el('timelineTrack'), view=el('timelineView'), rail=el('timelineRail');
const marks={a:false,b:false};
function drawMarkers(){
  for(const id of ['a','b']){
    const marker=el('marker'+id.toUpperCase());
    marker.hidden=!marks[id];
    if(marks[id]) marker.style.left=100*Number(el(id).value)/audio.duration+'%';
  }
}
el('zoom').oninput=()=>{
  const factor=Number(el('zoom').value);
  const center=(view.scrollLeft+view.clientWidth/2-22)/rail.clientWidth;
  const playhead=audio.currentTime/audio.duration;
  const anchor=playhead*rail.clientWidth+22-view.scrollLeft;
  const usePlayhead=anchor>=0 && anchor<=view.clientWidth;
  track.style.width='calc('+factor*100+'% - 44px)';
  view.scrollLeft=22+(usePlayhead?playhead:center)*rail.clientWidth-(usePlayhead?anchor:view.clientWidth/2);
  el('zoomValue').textContent=factor+'×';
};
for(const id of ['a','b']){
  const grip=el('marker'+id.toUpperCase()).firstElementChild;
  let offset=0;
  grip.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0)return;
    stop();grip.setPointerCapture(e.pointerId);
    offset=e.clientX-(grip.getBoundingClientRect().left+grip.offsetWidth/2);
  };
  grip.onpointermove=e=>{
    if(!grip.hasPointerCapture(e.pointerId))return;
    const rect=rail.getBoundingClientRect();
    const time=(e.clientX-offset-rect.left)*audio.duration/rect.width;
    const [a,b]=limits();
    if(id==='a')setBounds(Math.min(time,b-.1),b);
    else setBounds(a,time);
    phaseText(id.toUpperCase()+' · '+stamps(Number(el(id).value)));
  };
}
function positions(){
  const t=audio.currentTime||0;el('position').textContent=stamps(t);el('seek').value=t;
}

el('seek').oninput=()=>{if(ready()){stop();const time=Number(el('seek').value);audio.currentTime=time;el('position').textContent=stamps(time);phaseText('Position the playhead, then set A or B.')}};
function setBounds(a,b){
  if(!ready())return;
  a=Math.min(audio.duration-.1,Math.max(0,a));b=Math.min(audio.duration,Math.max(a+.1,b));
  el('a').value=a.toFixed(2);el('b').value=b.toFixed(2);drawMarkers();
}
for(const id of ['a','b'])el(id).onchange=()=>{stop();marks[id]=true;setBounds(...limits());phaseText('Loop updated.')};
el('clearLoop').onclick=()=>{if(ready()){stop();marks.a=marks.b=false;setBounds(0,audio.duration);phaseText('Loop points cleared. The full recording is selected.')}};
el('setA').onclick=()=>{if(ready()){const t=audio.currentTime;marks.a=true;setBounds(t,limits()[1]>t+.1?limits()[1]:audio.duration);phaseText('A set at '+stamps(limits()[0]))}};
el('setB').onclick=()=>{if(ready()){if(audio.currentTime<=limits()[0]+.1){phaseText('Place B after A.');return}marks.b=true;setBounds(limits()[0],audio.currentTime);phaseText('B set at '+stamps(limits()[1]))}};
async function listen(id,seek){
  if(id!==serial)return;
  phase='listen';if(seek)audio.currentTime=limits()[0];
  try{await audio.play();if(id!==serial)return;phaseText('Listen');watch(id)}
  catch{if(id===serial){stop();phaseText('Playback could not start. Press Play or choose another recording.')}}
}
function watch(id){
  if(id!==serial||phase!=='listen')return;
  clearTimeout(timer);
  const [a,b]=limits();positions();
  if(!audio.seeking&&(audio.ended||audio.currentTime>=b-.012)){
    phase='boundary';
    const delay=el('mode').value==='reply'?(b-a)*1000/audio.playbackRate*Number(el('reply').value):0;
    if(delay){phase='reply';audio.pause();phaseText('My turn')}
    timer=setTimeout(()=>{if(id!==serial)return;setRate(Number(speed.value)+Number(el('step').value));listen(id,true)},delay);return;
  }
  timer=setTimeout(()=>watch(id),20);
}

function start(rewind){
  if(!ready()){phaseText('Load a file or video first.');return}
  stop();const id=serial,[a,b]=limits(),beats=number('count',0,8),interval=60000/number('bpm',30,300);
  el('play').textContent='Pause';const fromA=rewind||audio.currentTime<a||audio.currentTime>=b-.02;
  if(!beats){listen(id,fromA);return}
  phase='count';const ctx=sound();
  function count(n){if(id!==serial)return;if(n===0){listen(id,fromA);return}phaseText('Count in · '+n);tone(ctx,ctx.currentTime+.005,900,.045,.22);timer=setTimeout(()=>count(n-1),interval)}
  count(beats);
}
el('play').onclick=()=>{if(phase==='stopped'){
            if(audio.currentTime<limits()[0]||audio.currentTime>=limits()[1])audio.currentTime=limits()[0];
            phase='listen';el('play').textContent='Pause';phaseText('Listen');watch(serial);
          }else{stop();phaseText('Paused')}};
el('restart').onclick=()=>start(true);
function load(input,settings={}){
  const online=typeof input==='string'?videoLink(input):null;
  stop();
  const token=++loadId;
  initialized=false;
  if(audio.dispose)audio.dispose();
  else {audio.onloadedmetadata=audio.onerror=audio.ontimeupdate=audio.onended=null;audio.removeAttribute('src');audio.load();}
  el('screen').replaceChildren();
  if(url)URL.revokeObjectURL(url);
  url='';
  source=online?.url??input;
  marks.a=marks.b=false;drawMarkers();
  el('zoom').disabled=true;el('zoom').value=1;track.style.width='';el('zoomValue').textContent='1×';view.scrollLeft=0;
  for(const key of ['seek','clearLoop','speed','play','restart','setA','setB','a','b'])el(key).disabled=true;
  for(const key of ['seek','a','b'])el(key).value=0;
  el('position').textContent=stamps(0);
  el('track').textContent=settings.filename||input.name||(online?.id?'YouTube video':online.url);
  el('link').value=online?.url??'';
  if(online)el('file').value='';
  phaseText('Loading…');
  function failure(message){
    if(token!==loadId)return;
    stop();initialized=false;
    for(const key of ['seek','clearLoop','speed','zoom','play','restart','setA','setB','a','b'])el(key).disabled=true;
    phaseText(message);
  }
  function metadata(){
    if(token!==loadId||initialized)return;
    if(!Number.isFinite(audio.duration)||audio.duration<=.12){failure('This source needs a fixed duration for looping.');return}
    initialized=true;
    for(const key of ['seek','clearLoop','zoom','play','restart','setA','setB','a','b'])el(key).disabled=false;
    el('seek').max=audio.duration;
    marks.a=settings.marks?.a??('a' in settings);marks.b=settings.marks?.b??('b' in settings);
    setBounds(settings.a??0,settings.b??audio.duration);
    for(const k of ['notes','name','mode','reply','step','count','bpm'])if(k in settings)el(k).value=settings[k];
    const rates=audio.rates;
    showRates(rates?.length?rates.map(r=>Math.round(r*100)):rates?[100]:nativeRates);
    speed.disabled=!!rates&&rates.length<2;
    setRate(Number(settings.speed??100));
    if(limits()[0]>0)audio.currentTime=limits()[0];
    positions();phaseText('Ready · '+stamps(limits()[0])+' to '+stamps(limits()[1]));
  }
  if(online?.id){
    audio=youtubeMedia(online.id,{
      ready:metadata,status:phaseText,error:failure,
      rate:r=>{speed.value=String(Math.round(r*100))},
      blocked:()=>{stop();phaseText('Tap Play inside the YouTube video to begin.')},
      state:state=>{
        if(token!==loadId)return;
        if(state===1){
          metadata();
          if(!ready())return;
          if(phase==='stopped'){
            if(audio.currentTime<limits()[0]||audio.currentTime>=limits()[1])audio.currentTime=limits()[0];
            phase='listen';el('play').textContent='Pause';phaseText('Listen');watch(serial);
          }
        }else if(state===2&&phase==='listen'&&!audio.seeking){
          stop();positions();phaseText('Paused');
        }else if(state===0)watch(serial);
      }
    });
  }else{
    const isVideo=online||input.type?.startsWith('video/')||/\.(mp4|mov|webm|m4v|ogv)$/i.test(input.name);
    audio=document.createElement(isVideo?'video':'audio');
    audio.preload='auto';audio.playsInline=true;audio.preservesPitch=true;audio.webkitPreservesPitch=true;
    if(isVideo)el('screen').append(audio);
    audio.onloadedmetadata=metadata;audio.ontimeupdate=positions;audio.onended=()=>watch(serial);
    audio.onerror=()=>failure(online?'Could not play this link. Use a direct media file URL or a YouTube video link.':'Could not play this file. Try MP4, WAV or MP3.');
    audio.src=online?.url??(url=URL.createObjectURL(input));
  }
}
el('sources').onsubmit=e=>{
  e.preventDefault();
  try{
    const link=videoLink(el('link').value.trim());
    load(link.url,{name:link.id?'YouTube '+link.id:new URL(link.url).pathname.split('/').pop()||'Online video',notes:''});
    el('library').value='';
  }catch(error){phaseText(error.message)}
};
el('file').onchange=e=>{const f=e.target.files[0];if(f){el('library').value='';load(f,{name:f.name.replace(/\.[^.]+$/,''),notes:''})}};
const db=new Promise((resolve,reject)=>{const req=indexedDB.open('AtomicForge.TimeMachine',1);req.onupgradeneeded=()=>req.result.createObjectStore('phrases',{keyPath:'id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
async function store(method,arg){const d=await db;return new Promise((resolve,reject)=>{const tx=d.transaction('phrases',method==='put'?'readwrite':'readonly');const req=tx.objectStore('phrases')[method](...(arg===undefined?[]:[arg]));tx.oncomplete=()=>resolve(req.result);tx.onabort=tx.onerror=()=>reject(tx.error)})}
async function refresh(selected=''){const list=el('library');list.replaceChildren(new Option('Choose a phrase',''));for(const key of await store('getAllKeys'))list.add(new Option(key,key));list.value=selected}
refresh().catch(()=>phaseText('Phrase storage unavailable in this browser.'));
el('save').onclick=async()=>{
  if(!ready()||!source)return phaseText('Choose a recording first.');
  const name=el('name').value.trim();if(!name)return phaseText('Name the phrase first.');
  if([...el('library').options].some(o=>o.value===name)&&el('library').value!==name&&!confirm('Replace the saved phrase with this name?'))return;
  const [a,b]=limits(),item={id:name,name,a,b,marks:{...marks},...(typeof source==='string'?{url:source}:{file:source}),filename:el('track').textContent};
  for(const k of ['mode','reply','count','bpm','step','speed','notes'])item[k]=el(k).value;
  try{await store('put',item);await refresh(name);phaseText(item.url?'Phrase and video link saved.':'Phrase and recording saved.')}catch{phaseText('Could not save the recording. Check browser storage space.')}
};
el('library').onchange=async e=>{const id=e.target.value;if(!id)return;const token=++loadId;try{const v=await store('get',id);if(v&&token===loadId)load(v.url??v.file,v)}catch{phaseText('Could not open this phrase.')}};
const bindings=readSetting('timeMachine.midi',{});
function midiMessage(e){const [status,n,v]=e.data,type=status>>4;if(!(type===12||((type===9||type===11)&&v>0)))return;
  const key=status+'-'+n;if(learning){bindings[key]=el('action').value;saveSetting('timeMachine.midi',bindings);learning=false;el('midiStatus').textContent='Assigned '+bindings[key];return}
  const action=bindings[key];if(action==='mode'){el('mode').value=el('mode').value==='loop'?'reply':'loop'}else if(['play','restart','setA','setB'].includes(action))el(action).click();
}
function connect(){for(const input of midi.inputs.values())input.onmidimessage=midiMessage}
async function enableMidi(learn){try{midi??=await navigator.requestMIDIAccess();connect();midi.onstatechange=connect;learning=learn;el('midiStatus').textContent=learn?'Press the footswitch to assign.':'Footswitches connected.'}catch{el('midiStatus').textContent='MIDI unavailable. Check browser support and controller permission.'}}
el('learn').onclick=()=>enableMidi(true);
el('connectMidi').onclick=()=>enableMidi(false);
window.addEventListener('pagehide',stop);
