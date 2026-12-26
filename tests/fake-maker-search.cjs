const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(require('node:path').join(__dirname,'../FakeMaker.html'),'utf8');
const source=html.slice(html.indexOf('function videoOption('),html.indexOf('findForm.onsubmit='));
class Element {
  constructor(){this.children=[];this.value=''}
  append(...nodes){this.children.push(...nodes)}
}
const els=new Map();
const $=s=>{if(!els.has(s))els.set(s,new Element());return els.get(s)};
const ctx={$,document:{createElement:()=>new Element(),createElementNS:()=>new Element()},
  URL,URLSearchParams,searchId:1,webUrl:s=>new URL(s),mobileCapture:()=>true,
  request:async url=>({json:async()=>url.includes('archive.org')?
    {response:{docs:[{identifier:'test-video',title:'Song',creator:'Artist'}]}}:
    url.includes('commons')?{error:{info:'busy'}}:
    {items:[{id:{videoId:'abc'},snippet:{title:'Official video'}}]}})};
ctx.message=$("#lookupMessage");ctx.choices=$("#songChoices");
vm.createContext(ctx);vm.runInContext(source,ctx);
$('\x23youtubeKey').value='test-key';
(async()=>{
 await ctx.videoSearch('Song','Artist',1);
 assert.equal($('\x23songChoices').children.length,2);
 assert.match($('\x23lookupMessage').textContent,/2 video options/);
 assert.match($('\x23lookupMessage').textContent,/unavailable/);
 console.log('Video search and provider fallback passed');
})().catch(e=>{console.error(e);process.exitCode=1});
