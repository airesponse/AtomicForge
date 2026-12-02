'use strict';
importScripts('fake-maker-engine.js');

const engine=self.FakeEngine;
let context=null;
let audio=null;

self.onmessage=async({data:{id,type,samples,options}})=>{
  const progress=(stage,value)=>self.postMessage({id,progress:[stage,value]});
  try{
    let result;
    switch(type){
      case 'analyze':
        audio=samples;
        context=await engine.analyzeAudio(audio,progress);
        progress('build',0);
        result=engine.buildSong(context,options);
        progress('build',1);
        break;
      case 'melody':
        if(!context||!audio)throw new Error('Load a recording before tracking melody.');
        try{context.notes=await engine.trackPitch(audio,engine.SR,progress)}
        finally{audio=null}
        break;
      case 'build':
        if(!context)throw new Error('Load a recording before rebuilding.');
        result=engine.buildSong(context,options);
        break;
      default:
        throw new Error('Unknown audio analysis request.');
    }
    self.postMessage({id,result});
  }catch(error){
    self.postMessage({id,error:error.message||String(error)});
  }
};
