(function(root){
'use strict';
const SR=22050, NB=16;
const NOTE_SHARP=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const NOTE_FLAT=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const FLAT_MAJ=new Set([5,10,3,8,1,6]), FLAT_MIN=new Set([2,7,0,5,10,3]);
const TUNING=[40,45,50,55,59,64];
const tick=()=>new Promise(r=>setTimeout(r,0));
const pcName=(pc,fl)=>(fl?NOTE_FLAT:NOTE_SHARP)[((pc%12)+12)%12];
const mean=a=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i];return a.length?s/a.length:0};
const std=a=>{const m=mean(a);let s=0;for(let i=0;i<a.length;i++)s+=(a[i]-m)*(a[i]-m);return Math.sqrt(s/(a.length||1))};
function percentile(a,p){const b=Array.from(a).sort((x,y)=>x-y);return b.length?b[Math.min(b.length-1,Math.max(0,Math.floor(p*(b.length-1))))]:0}
const median=a=>percentile(a,0.5);

class FFT{
  constructor(n){this.n=n;const h=n>>1;this.cos=new Float64Array(h);this.sin=new Float64Array(h);
    for(let i=0;i<h;i++){const a=2*Math.PI*i/n;this.cos[i]=Math.cos(a);this.sin[i]=Math.sin(a)}
    this.rev=new Uint32Array(n);const bits=Math.log2(n)|0;
    for(let i=0;i<n;i++){let r=0,x=i;for(let b=0;b<bits;b++){r=(r<<1)|(x&1);x>>=1}this.rev[i]=r}}
  transform(re,im){
    const n=this.n,rev=this.rev,cs=this.cos,sn=this.sin;
    for(let i=0;i<n;i++){const j=rev[i];if(j>i){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
    for(let size=2;size<=n;size<<=1){const half=size>>1,step=n/size;
      for(let i=0;i<n;i+=size){for(let j=i,k=0;j<i+half;j++,k+=step){const l=j+half;
        const tr=re[l]*cs[k]+im[l]*sn[k], ti=im[l]*cs[k]-re[l]*sn[k];
        re[l]=re[j]-tr;im[l]=im[j]-ti;re[j]+=tr;im[j]+=ti}}}
  }
}
function hann(n){const w=new Float64Array(n);for(let i=0;i<n;i++)w[i]=0.5-0.5*Math.cos(2*Math.PI*i/(n-1));return w}
function biquad(x,type,fc,fs){
  const Q=0.7071,w0=2*Math.PI*fc/fs,al=Math.sin(w0)/(2*Q),c=Math.cos(w0);
  let b0,b1,b2;
  if(type==='lp'){b0=(1-c)/2;b1=1-c;b2=(1-c)/2}else{b0=(1+c)/2;b1=-(1+c);b2=(1+c)/2}
  const a0=1+al,a1=-2*c,a2=1-al;b0/=a0;b1/=a0;b2/=a0;const A1=a1/a0,A2=a2/a0;
  const y=new Float32Array(x.length);let x1=0,x2=0,y1=0,y2=0;
  for(let i=0;i<x.length;i++){const v=x[i];const o=b0*v+b1*x1+b2*x2-A1*y1-A2*y2;y[i]=o;x2=x1;x1=v;y2=y1;y1=o}
  return y;
}

/* ---------- chord model ---------- */
const CHORD_TYPES=[
 {id:'maj',sfx:'',pcs:[0,4,7],w:[1,.85,.9],pen:0,fam:'maj'},
 {id:'min',sfx:'m',pcs:[0,3,7],w:[1,.85,.9],pen:0,fam:'min'},
 {id:'7',sfx:'7',pcs:[0,4,7,10],w:[1,.85,.9,.7],pen:.05,fam:'maj'},
 {id:'m7',sfx:'m7',pcs:[0,3,7,10],w:[1,.85,.9,.7],pen:.05,fam:'min'},
 {id:'maj7',sfx:'maj7',pcs:[0,4,7,11],w:[1,.85,.9,.7],pen:.07,fam:'maj'},
 {id:'sus4',sfx:'sus4',pcs:[0,5,7],w:[1,.85,.9],pen:.07,fam:'sus'},
 {id:'sus2',sfx:'sus2',pcs:[0,2,7],w:[1,.85,.9],pen:.08,fam:'sus'},
 {id:'5',sfx:'5',pcs:[0,7],w:[1,.9],pen:.07,fam:'pow'}
];
const NT=CHORD_TYPES.length, NS=NT*12;
const TEMPL=[];
for(let t=0;t<NT;t++){const T=CHORD_TYPES[t];for(let r=0;r<12;r++){const v=new Float64Array(12);T.pcs.forEach((p,i)=>v[(r+p)%12]=T.w[i]);let n=0;for(let i=0;i<12;i++)n+=v[i]*v[i];n=Math.sqrt(n);for(let i=0;i<12;i++)v[i]/=n;TEMPL.push(v)}}
const stRoot=s=>s%12, stType=s=>(s/12)|0;
const chordName=(s,fl)=>pcName(stRoot(s),fl)+CHORD_TYPES[stType(s)].sfx;
const ROMAN=['I','bII','II','bIII','III','IV','#IV','V','bVI','VI','bVII','VII'];
function romanFor(s,tonic){
  const T=CHORD_TYPES[stType(s)],d=(stRoot(s)-tonic+12)%12;let r=ROMAN[d];
  if(T.fam==='min')r=r.toLowerCase();
  const sfx={'7':'7','m7':'7','maj7':'maj7','sus4':'sus4','sus2':'sus2','5':'5'}[T.id]||'';
  return r+sfx;
}
const SCALES={major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10],majPent:[0,2,4,7,9],minPent:[0,3,5,7,10],blues:[0,3,5,6,7,10],majBlues:[0,2,3,4,7,9],
 mixolydian:[0,2,4,5,7,9,10],dorian:[0,2,3,5,7,9,10],lydian:[0,2,4,6,7,9,11],phrygian:[0,1,3,5,7,8,10]};
const KS_MAJ=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88];
const KS_MIN=[6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
function pearson(a,b){const ma=mean(a),mb=mean(b);let n=0,da=0,db=0;for(let i=0;i<a.length;i++){const x=a[i]-ma,y=b[i]-mb;n+=x*y;da+=x*x;db+=y*y}return n/(Math.sqrt(da*db)||1)}
function keyScores(chroma){
  const out=[];
  for(let t=0;t<12;t++){
    const rot=new Array(12);for(let i=0;i<12;i++)rot[i]=chroma[(i+t)%12];
    out.push({tonic:t,mode:'major',score:pearson(rot,KS_MAJ)});
    out.push({tonic:t,mode:'minor',score:pearson(rot,KS_MIN)});
  }
  return out.sort((a,b)=>b.score-a.score);
}
const useFlats=(t,m)=>m==='major'?FLAT_MAJ.has(t):FLAT_MIN.has(t);

/* ---------- audio analysis (heavy, async) ---------- */
function estimateTempo(env,fr){
  const lagLo=Math.floor(fr*60/215),lagHi=Math.ceil(fr*60/55),maxLag=Math.min(lagHi*4+2,env.length-2);
  const acf=new Float64Array(maxLag+1);
  for(let L=lagLo;L<=maxLag;L++){let s=0;const n=env.length-L;for(let i=0;i<n;i++)s+=env[i]*env[i+L];acf[L]=s/n}
  const sc=new Float64Array(lagHi+2);let bi=lagLo,bv=-1;
  for(let L=lagLo;L<=lagHi;L++){
    const bpm=60*fr/L,prior=Math.exp(-0.5*Math.pow(Math.log2(bpm/118)/0.85,2));
    let s=acf[L];if(2*L<=maxLag)s+=0.5*acf[2*L];if(4*L<=maxLag)s+=0.25*acf[4*L];
    sc[L]=s*prior;if(sc[L]>bv){bv=sc[L];bi=L}
  }
  let Lr=bi;
  if(bi>lagLo&&bi<lagHi){const a=sc[bi-1],b=sc[bi],c=sc[bi+1],d=a-2*b+c;if(d)Lr=bi+0.5*(a-c)/d}
  return {bpm:60*fr/Lr,lag:Lr};
}

async function analyzeAudio(x,progress){
  progress=progress||(()=>{});
  const sr=SR;
  if(x.length<sr*6)throw new Error('That clip is too short to analyze (need at least ~6 seconds).');
  const ctx={sr,duration:x.length/sr};
  /* pass 1: onset flux + rms */
  const N1=1024,H1=256,fft1=new FFT(N1),win1=hann(N1);
  const nF1=Math.floor((x.length-N1)/H1)+1,fr=sr/H1;
  const flux=new Float32Array(nF1),rms=new Float32Array(nF1);
  {const re=new Float64Array(N1),im=new Float64Array(N1),prev=new Float64Array(N1/2);
   for(let f=0;f<nF1;f++){
    const o=f*H1;let e=0;
    for(let i=0;i<N1;i++){const v=x[o+i];re[i]=v*win1[i];im[i]=0;e+=v*v}
    rms[f]=Math.sqrt(e/N1);fft1.transform(re,im);
    let s=0;for(let k=1;k<N1/2;k++){const m=Math.sqrt(re[k]*re[k]+im[k]*im[k]),l=Math.log(1+m*10),d=l-prev[k];if(d>0)s+=d;prev[k]=l}
    flux[f]=s;
    if((f&1023)===0){progress('rhythm',0.5*f/nF1);await tick()}
   }}
  const env=new Float32Array(nF1),pre=new Float64Array(nF1+1);
  for(let i=0;i<nF1;i++)pre[i+1]=pre[i]+flux[i];
  const w=Math.round(0.4*fr);
  for(let i=0;i<nF1;i++){const a=Math.max(0,i-w),b=Math.min(nF1,i+w+1);const m=(pre[b]-pre[a])/(b-a);env[i]=Math.max(0,flux[i]-m)}
  const em=mean(env)||1;for(let i=0;i<nF1;i++)env[i]/=em;
  progress('rhythm',0.55);
  ctx.tempo=estimateTempo(env,fr);
  Object.assign(ctx,{N1,H1,fr1:fr,env,rms,nF1});
  progress('rhythm',1);await tick();
  /* pass 2: chroma + bands */
  const N2=4096,H2=1024,fft2=new FFT(N2),win2=hann(N2);
  const nF2=Math.floor((x.length-N2)/H2)+1;
  const bassChroma=new Float32Array(nF2*12);
  const c36=new Float32Array(nF2*36),bands=new Float32Array(nF2*NB);
  const binBand=new Int8Array(N2/2).fill(-1);
  for(let k=1;k<N2/2;k++){const f=k*sr/N2;if(f<80||f>=8000)continue;binBand[k]=Math.min(NB-1,Math.floor(Math.log(f/80)/Math.log(100)*NB))}
  const kLo=Math.ceil(60*N2/sr),kHi=Math.floor(3200*N2/sr);
  {const re=new Float64Array(N2),im=new Float64Array(N2),mg=new Float64Array(N2/2+1);
   for(let f=0;f<nF2;f++){
    const o=f*H2;for(let i=0;i<N2;i++){re[i]=x[o+i]*win2[i];im[i]=0}
    fft2.transform(re,im);
    let mx=0;for(let k=0;k<=N2/2;k++){mg[k]=Math.sqrt(re[k]*re[k]+im[k]*im[k]);if(k>=kLo&&k<=kHi&&mg[k]>mx)mx=mg[k]}
    const thr=Math.max(mx*0.04,1.0),base=f*36;
    for(let k=kLo;k<=kHi;k++){const m=mg[k];
      if(m>thr&&m>mg[k-1]&&m>=mg[k+1]){
        const a=mg[k-1],c=mg[k+1],d=a-2*m+c,dl=d?0.5*(a-c)/d:0,fq=(k+dl)*sr/N2;
        const midi=69+12*Math.log2(fq/440);let idx=Math.round(midi*3)%36;if(idx<0)idx+=36;
        // Sonic Scope separates low-register root support from full-band chord tones.
        if(midi>=35&&midi<=59)bassChroma[f*12+(Math.round(midi)%12)]+=Math.sqrt(m/mx)/Math.pow(fq/110,.14);
        c36[base+idx]+=Math.pow(m/mx,0.6)*(fq>1600?0.5:1);
      }}
    const bb=f*NB;for(let k=1;k<N2/2;k++){const b=binBand[k];if(b>=0)bands[bb+b]+=mg[k]*mg[k]}
    for(let b=0;b<NB;b++)bands[bb+b]=Math.log(1e-3+bands[bb+b]);
    if((f&255)===0){progress('harmony',f/nF2);await tick()}
   }}
  const S36=new Float64Array(36);for(let f=0;f<nF2;f++)for(let i=0;i<36;i++)S36[i]+=c36[f*36+i];
  let bt=0,bs=-1;for(let t=-1;t<=1;t++){let s=0;for(let c=0;c<12;c++)for(let d=-1;d<=1;d++)s+=S36[((3*c+t+d)%36+36)%36];if(s>bs){bs=s;bt=t}}
  const chroma=new Float32Array(nF2*12),g=new Float64Array(12);
  for(let f=0;f<nF2;f++){let tot=0;for(let c=0;c<12;c++){let s=0;for(let d=-1;d<=1;d++)s+=c36[f*36+((3*c+bt+d)%36+36)%36];chroma[f*12+c]=s;tot+=s}
    if(tot>0)for(let c=0;c<12;c++)g[c]+=chroma[f*12+c]/tot}
  Object.assign(ctx,{N2,H2,nF2,chroma,bassChroma,bands,tuning:bt});
  if(!g.some(value=>value>0))throw Error('No pitched audio was detected. Check the recording or shared-tab audio.');
  ctx.keyGuess=keyScores(Array.from(g))[0];
  progress('harmony',1);await tick();
  return ctx;
}

async function trackPitch(x,sr,progress){
  let y=biquad(x,'lp',1800,sr);y=biquad(y,'lp',1800,sr);y=biquad(y,'hp',150,sr);y=biquad(y,'hp',150,sr);
  const dec=2,fs=sr/dec,n=Math.floor(y.length/dec),z=new Float32Array(n);
  for(let i=0;i<n;i++)z[i]=y[i*dec];
  const W=512,H=256,tauMax=Math.floor(fs/140),tauMin=Math.floor(fs/1000);
  const nFr=Math.floor((n-W-tauMax)/H)+1;
  if(nFr<10)return [];
  const rmsA=new Float32Array(nFr);
  for(let f=0;f<nFr;f++){let e=0;const o=f*H;for(let j=0;j<W;j++)e+=z[o+j]*z[o+j];rmsA[f]=Math.sqrt(e/W)}
  const thr=0.12*percentile(rmsA,0.9);
  const midi=new Float32Array(nFr).fill(NaN),d=new Float32Array(tauMax+2),cm=new Float32Array(tauMax+2);
  let voiced=0;
  for(let f=0;f<nFr;f++){
    if((f&63)===0){progress('melody',f/nFr);await tick()}
    if(rmsA[f]<thr)continue;
    const o=f*H;
    for(let tau=1;tau<=tauMax;tau++){let s=0;for(let j=0;j<W;j++){const dl=z[o+j]-z[o+j+tau];s+=dl*dl}d[tau]=s}
    let run=0;cm[0]=1;for(let tau=1;tau<=tauMax;tau++){run+=d[tau];cm[tau]=d[tau]*tau/(run||1)}
    let found=-1;
    for(let tau=tauMin;tau<tauMax;tau++){if(cm[tau]<0.15){while(tau+1<tauMax&&cm[tau+1]<cm[tau])tau++;found=tau;break}}
    if(found<0)continue;
    let tf=found;const s0=cm[found-1],s1=cm[found],s2=cm[found+1],dn=2*(2*s1-s0-s2);if(dn>1e-9)tf=found+(s2-s0)/dn;
    const f0=fs/tf;if(f0<140||f0>1100)continue;
    midi[f]=69+12*Math.log2(f0/440);voiced++;
  }
  const notes=[];let cur=null,gap=0;
  const tt=f=>(f*H+W/2)/fs;
  const fin=c=>{if(c.cnt>=3){const ms=c.ms.slice().sort((a,b)=>a-b);notes.push({m:Math.round(ms[ms.length>>1]),t0:tt(c.start)-0.5*H/fs,t1:tt(c.last)+0.5*H/fs,e:c.e/c.cnt})}};
  for(let f=0;f<nFr;f++){
    const m=midi[f];
    if(isNaN(m)){if(cur){gap++;if(gap>2){fin(cur);cur=null}}continue}
    if(cur){
      const mm=cur.sum/cur.cnt,p1=f>0?rmsA[f-1]:1e9,p2=f>1?rmsA[f-2]:1e9;
      const reat=cur.cnt>=3&&rmsA[f]>1.7*Math.min(p1,p2);
      if(Math.abs(m-mm)>0.7||reat){fin(cur);cur=null}
      else{cur.sum+=m;cur.cnt++;cur.last=f;cur.e+=rmsA[f];cur.ms.push(m);gap=0;continue}
    }
    cur={start:f,last:f,sum:m,cnt:1,e:rmsA[f],ms:[m]};gap=0;
  }
  if(cur)fin(cur);
  notes.voicedRatio=voiced/nFr;
  progress('melody',1);
  return notes;
}

/* ---------- beat tracking ---------- */
function trackBeats(env,period,alpha){
  const n=env.length,cs=new Float64Array(n),bp=new Int32Array(n).fill(-1);
  const lo=Math.max(1,Math.round(period*0.5)),hi=Math.round(period*2);
  for(let t=0;t<n;t++){
    let best=0,bi=-1;const pLo=Math.max(0,t-hi),pHi=t-lo;
    for(let p=pLo;p<=pHi;p++){const r=Math.log((t-p)/period),v=cs[p]-alpha*r*r;if(v>best){best=v;bi=p}}
    cs[t]=env[t]+best;bp[t]=bi;
  }
  let bt=n-1,bv=-1;for(let i=Math.max(0,n-hi);i<n;i++)if(cs[i]>bv){bv=cs[i];bt=i}
  const beats=[];for(let i=bt;i>=0;i=bp[i])beats.push(i);
  return beats.reverse();
}
function regularize(bf,period,nF){
  const out=[];
  for(let i=0;i<bf.length;i++){
    if(i>0){const gap=bf[i]-bf[i-1],k=Math.round(gap/period);
      if(k>1&&Math.abs(gap/k-period)<0.25*period)for(let j=1;j<k;j++)out.push(bf[i-1]+gap*j/k)}
    out.push(bf[i]);
  }
  const lp=(a,b)=>{const d=[];for(let i=a+1;i<=b&&i<out.length;i++)d.push(out[i]-out[i-1]);return d.length?median(d):period};
  const ps=lp(0,Math.min(8,out.length-1)),pe=lp(Math.max(0,out.length-9),out.length-1);
  while(out[0]-ps>=0)out.unshift(out[0]-ps);
  while(out[out.length-1]+pe<nF)out.push(out[out.length-1]+pe);
  return out;
}

/* ---------- song builder (fast, sync; re-run on tempo/meter overrides) ---------- */
function closestBar(bars,edit){
  let target=null,best=-Infinity;
  for(const bar of bars){
    const overlap=Math.min(bar.t1,edit.t1)-Math.max(bar.t0,edit.t0);
    if(overlap>best){best=overlap;target=bar}
  }
  return target;
}

function buildSong(ctx,opts){
  opts=opts||{};
  const sr=ctx.sr,fr=ctx.fr1,H1=ctx.H1,N1=ctx.N1,tempoScale=opts.tempoScale||1;
  const period0=fr*60/(ctx.tempo.bpm*tempoScale);
  let bf=trackBeats(ctx.env,period0,100);
  if(bf.length<8){bf=[];for(let t=0;t<ctx.env.length;t+=period0)bf.push(t)}
  const diffs=[];for(let i=1;i<bf.length;i++){const d=bf[i]-bf[i-1];if(d>0.85*period0&&d<1.15*period0)diffs.push(d)}
  const periodEst=diffs.length>4?mean(diffs):period0;
  const bpm=60*fr/periodEst;
  const bfr=regularize(bf,periodEst,ctx.env.length-1);
  const B=bfr.map(f=>(f*H1+N1/2)/sr),nBeat=B.length;
  const bdur=i=>i+1<nBeat?B[i+1]-B[i]:B[i]-B[i-1];
  const meanBeat=60/bpm;
  /* beat-synchronous chroma / bands / energy */
  const bc=[],bb=[],bassBeats=[],brms=new Float32Array(nBeat),bon=new Float32Array(nBeat);
  const frameOf2=t=>Math.round((t*sr-ctx.N2/2)/ctx.H2);
  for(let b=0;b<nBeat;b++){
    const t0=B[b],dt=bdur(b);
    let f0=Math.ceil((t0+0.1*dt)*sr/ctx.H2-ctx.N2/2/ctx.H2),f1=Math.floor((t0+0.8*dt)*sr/ctx.H2-ctx.N2/2/ctx.H2);
    const cl=v=>Math.max(0,Math.min(ctx.nF2-1,v));
    if(f1<f0){f0=f1=cl(frameOf2(t0+0.4*dt))}
    f0=cl(f0);f1=cl(f1);
    const c=new Float64Array(12),bd=new Float64Array(NB);let cnt=0;
    for(let f=f0;f<=f1;f++){let tot=0;for(let i=0;i<12;i++)tot+=ctx.chroma[f*12+i];if(tot<=0)continue;for(let i=0;i<12;i++)c[i]+=ctx.chroma[f*12+i]/tot;for(let i=0;i<NB;i++)bd[i]+=ctx.bands[f*NB+i];cnt++}
    const bass=new Float32Array(12);
    for(let f=f0;f<=f1;f++)for(let i=0;i<12;i++)bass[i]+=ctx.bassChroma[f*12+i];
    const totalBass=bass.reduce((a,b)=>a+b,0);
    bassBeats.push(totalBass?bass.map(x=>x/totalBass):bass);
    let n=0;for(let i=0;i<12;i++)n+=c[i]*c[i];n=Math.sqrt(n);
    bc.push(n>0?c.map(v=>v/n):c);bb.push(cnt?bd.map(v=>v/cnt):bd);
    const r0=Math.max(0,Math.floor(t0*sr/H1)),r1=Math.min(ctx.nF1-1,Math.max(r0,Math.floor((t0+dt)*sr/H1)));
    let s=0;for(let f=r0;f<=r1;f++)s+=ctx.rms[f];brms[b]=s/(r1-r0+1);
    let ob=0;for(let f=Math.max(0,r0-2);f<=Math.min(ctx.nF1-1,r0+2);f++)ob=Math.max(ob,ctx.env[f]);bon[b]=ob;
  }
  const silentThr=0.07*percentile(brms,0.9);
  const silent=Array.from(brms,v=>v<silentThr);
  /* meter + downbeat */
  const nov=new Float32Array(nBeat);
  for(let b=1;b<nBeat;b++){let d=0;for(let i=0;i<12;i++)d+=bc[b][i]*bc[b-1][i];nov[b]=Math.max(0,1-d)}
  const fm=(a=>{const m=mean(a)||1;return Array.from(a,v=>v/m)});
  const fo=fm(bon),fn=fm(nov),fl=fm(brms),feat=fo.map((v,i)=>v+2*fn[i]+0.5*fl[i]);
  const fMean=mean(feat)||1;
  const bestPhase=m=>{let bp=0,bv=-1;for(let p=0;p<m;p++){let s=0,c=0;for(let b=p;b<nBeat;b+=m){s+=feat[b];c++}const v=(s/c)/fMean;if(v>bv){bv=v;bp=p}}return {phase:bp,v:bv}};
  const b3=bestPhase(3),b4=bestPhase(4);
  let m=opts.beatsPerBar||(b3.v>b4.v*1.12?3:4);
  const phase0=((m===3?b3:b4).phase+(opts.downbeat||0)+m)%m;
  const meterAuto=!opts.beatsPerBar;
  /* key (initial), chord emission */
  const key0=opts.keyOverride||ctx.keyGuess;
  const scalePcs0=SCALES[key0.mode],inScale=new Array(12).fill(false);scalePcs0.forEach(p=>inScale[(key0.tonic+p)%12]=true);
  const diaQ=key0.mode==='major'?['maj','min','min','maj','maj','min','dim']:['min','dim','maj','min','min','maj','maj'];
  const bonus=new Float64Array(NS);
  for(let s=0;s<NS;s++){const r=stRoot(s),T=CHORD_TYPES[stType(s)];if(!inScale[r]){bonus[s]=0;continue}
    const deg=scalePcs0.indexOf((r-key0.tonic+12)%12);
    if(T.fam==='sus'||T.fam==='pow')bonus[s]=0.04;else bonus[s]=(diaQ[deg]===T.fam)?0.05:0.02}
  /* Viterbi */
  const emit=new Float32Array(nBeat*NS);
  for(let b=0;b<nBeat;b++){if(silent[b])continue;
    for(let s=0;s<NS;s++){let d=0;const t=TEMPL[s];for(let i=0;i<12;i++)d+=bc[b][i]*t[i];emit[b*NS+s]=d+0.12*bassBeats[b][stRoot(s)]-CHORD_TYPES[stType(s)].pen+bonus[s]}}
  const back=new Uint8Array(nBeat*NS);let cur=new Float64Array(NS),nxt=new Float64Array(NS);
  for(let s=0;s<NS;s++)cur[s]=emit[s];
  for(let b=1;b<nBeat;b++){
    let bi=0,bv=-1e9;for(let s=0;s<NS;s++)if(cur[s]>bv){bv=cur[s];bi=s}
    const pos=((b-phase0)%m+m)%m,lam=pos===0?0.06:(m===4&&pos===2?0.11:0.2);
    for(let s=0;s<NS;s++){const stay=cur[s],sw=bv-lam;if(stay>=sw){nxt[s]=stay+emit[b*NS+s];back[b*NS+s]=s}else{nxt[s]=sw+emit[b*NS+s];back[b*NS+s]=bi}}
    const t=cur;cur=nxt;nxt=t;
  }
  const path=new Int16Array(nBeat);{let bi=0,bv=-1e9;for(let s=0;s<NS;s++)if(cur[s]>bv){bv=cur[s];bi=s}
    for(let b=nBeat-1;b>=0;b--){path[b]=bi;bi=back[b*NS+bi]}}
  /* bars */
  let barsRaw=[];
  for(let b0=phase0;b0+m<=nBeat;b0+=m){
    const seq=[];for(let k=0;k<m;k++)seq.push(silent[b0+k]?-1:path[b0+k]);
    let runs=[];for(let k=0;k<m;k++){const s=seq[k];if(s<0){if(runs.length)runs[runs.length-1].beats++;else runs.push({s:-1,beats:1});continue}
      if(runs.length&&(runs[runs.length-1].s===s||runs[runs.length-1].s===-1)){const r=runs[runs.length-1];r.s=s;r.beats++}else runs.push({s,beats:1})}
    const merge=()=>{let mi=0;for(let i=1;i<runs.length;i++)if(runs[i].beats<runs[mi].beats)mi=i;
      const nb=mi===0?1:(mi===runs.length-1?mi-1:(runs[mi-1].beats>=runs[mi+1].beats?mi-1:mi+1));
      runs[nb].beats+=runs[mi].beats;runs.splice(mi,1);
      for(let i=runs.length-1;i>0;i--)if(runs[i].s===runs[i-1].s){runs[i-1].beats+=runs[i].beats;runs.splice(i,1)}};
    while(runs.length>2)merge();
    if(runs.length===2&&Math.min(runs[0].beats,runs[1].beats)<2)merge();
    const t0=B[b0],t1=b0+m<nBeat?B[b0+m]:B[nBeat-1]+bdur(nBeat-1);
    let e=0,c=0;{const r0=Math.floor(t0*sr/H1),r1=Math.min(ctx.nF1-1,Math.floor(t1*sr/H1));for(let f=r0;f<=r1;f++){e+=ctx.rms[f];c++}}
    barsRaw.push({b0,t0,t1,runs,energy:c?e/c:0});
  }
  const be=barsRaw.map(b=>b.energy),loud=percentile(be,0.75);
  let i0=0,i1=barsRaw.length-1;
  while(i0<i1&&barsRaw[i0].energy<0.1*loud)i0++;
  while(i1>i0&&barsRaw[i1].energy<0.1*loud)i1--;
  barsRaw=barsRaw.slice(i0,i1+1);
  // Map each manual correction to the bar with the greatest time overlap.
  for(const edit of opts.chords||[]){
    const target=closestBar(barsRaw,edit);
    if(target){target.runs=[{s:edit.state,beats:m}];target.corrected=true}
  }
  let prevS=path[Math.min(nBeat-1,Math.max(0,barsRaw.length?barsRaw[0].b0:0))];
  for(const br of barsRaw){for(const r of br.runs){if(r.s<0)r.s=prevS;prevS=r.s}}
  const nb=barsRaw.length;
  /* key refinement from chord stats */
  const wBeats=new Float64Array(NS);barsRaw.forEach(br=>br.runs.forEach(r=>wBeats[r.s]+=r.beats));
  const totBeats=wBeats.reduce((a,b)=>a+b,0)||1;
  const gch=new Float64Array(12);for(let b=0;b<nBeat;b++)if(!silent[b])for(let i=0;i<12;i++)gch[i]+=bc[b][i];
  const cand=keyScores(Array.from(gch)).slice(0,4);
  let bestKey=null,bestV=-9;
  const lastChord=nb?barsRaw[nb-1].runs[barsRaw[nb-1].runs.length-1].s:-1,firstChord=nb?barsRaw[0].runs[0].s:-1;
  for(const k of cand){
    const sp=SCALES[k.mode];const set=new Set(sp.map(p=>(k.tonic+p)%12));
    let fit=0,tonicF=0;
    for(let s=0;s<NS;s++){if(!wBeats[s])continue;const T=CHORD_TYPES[stType(s)];
      if(T.pcs.every(p=>set.has((stRoot(s)+p)%12)))fit+=wBeats[s];
      if(stRoot(s)===k.tonic&&((k.mode==='minor'&&T.fam==='min')||(k.mode==='major'&&T.fam!=='min')))tonicF+=wBeats[s]}
    const ends=(lastChord>=0&&stRoot(lastChord)===k.tonic?0.1:0)+(firstChord>=0&&stRoot(firstChord)===k.tonic?0.05:0);
    const v=k.score+0.35*fit/totBeats+0.5*tonicF/totBeats+ends;
    if(v>bestV){bestV=v;bestKey=k}
  }
  const key={tonic:bestKey.tonic,mode:bestKey.mode,conf:bestKey.score};
  key.flats=useFlats(key.tonic,key.mode);key.name=pcName(key.tonic,key.flats)+' '+key.mode;
  const rel=key.mode==='major'?{tonic:(key.tonic+9)%12,mode:'minor'}:{tonic:(key.tonic+3)%12,mode:'major'};
  key.relative=pcName(rel.tonic,useFlats(rel.tonic,rel.mode))+' '+rel.mode;
  /* finalize bars */
  const fl_=key.flats;
  const bars=barsRaw.map((br,i)=>{
    let tt=br.t0;const chords=br.runs.map(r=>{const d=(br.t1-br.t0)/m;const o={s:r.s,name:chordName(r.s,fl_),roman:romanFor(r.s,key.tonic),beats:r.beats,t0:tt,t1:tt+r.beats*d};tt=o.t1;return o});
    let dom=chords[0];for(const c of chords)if(c.beats>dom.beats)dom=c;
    return {i,t0:br.t0,t1:br.t1,chords,dom:{s:dom.s,name:dom.name,roman:dom.roman},energy:br.energy,b0:br.b0,corrected:!!br.corrected};
  });
  /* chord vocabulary */
  const vmap=new Map();bars.forEach(b=>b.chords.forEach(c=>{const e=vmap.get(c.s)||{s:c.s,name:c.name,roman:c.roman,beats:0};e.beats+=c.beats;vmap.set(c.s,e)}));
  const chordVocab=Array.from(vmap.values()).sort((a,b)=>b.beats-a.beats);
  /* structure */
  const sections=structure(bars,bc,bb,m,nBeat);
  for(const section of sections)if(bars.slice(section.barStart,section.barEnd).some(bar=>bar.corrected))section.sameAs=null;
  /* progressions */
  const progressions=findProgressions(bars,sections);
  /* scales, capo */
  const scales=buildScales(key,wBeats);
  const capo=suggestCapo(key,chordVocab);
  /* licks */
  const chordAt=t=>{for(const b of bars)if(t>=b.t0&&t<b.t1){for(const c of b.chords)if(t<c.t1)return c.name;return b.dom.name}return null};
  const sectionAt=t=>{for(const s of sections)if(t>=s.t0&&t<s.t1)return s.label;return null};
  const licks=findLicks(ctx.notes||[],B,m,phase0,chordAt,sectionAt,meanBeat);
  const voicedRatio=ctx.notes?ctx.notes.voicedRatio||0:0;
  return {duration:ctx.duration,bpm,beatsPerBar:m,meterAuto,tempoScale,beats:B,key,bars,chordVocab,sections,progressions,scales,capo,licks,
    firstT:bars.length?bars[0].t0:0,lastT:bars.length?bars[bars.length-1].t1:ctx.duration,
    pitchReliable:voicedRatio>0.08&&(ctx.notes||[]).length>40};
}

/* ---------- structure ---------- */
function structure(bars,bc,bb,m,nBeat){
  const nb=bars.length;
  const mk=(i,label)=>({idx:i,barStart:0,barEnd:nb,t0:bars[0]?bars[0].t0:0,t1:bars[nb-1]?bars[nb-1].t1:0,cluster:0,base:label,label,energy:mean(bars.map(b=>b.energy)),sameAs:null});
  if(nb<8){const s=mk(0,'Song');return [s]}
  const feats=[];const bz=[];
  for(let i=0;i<nb;i++){
    const c=new Float64Array(12),bd=new Float64Array(NB);let cnt=0;
    for(let k=0;k<m;k++){const b=bars[i].b0+k;if(b>=nBeat)break;for(let j=0;j<12;j++)c[j]+=bc[b][j];for(let j=0;j<NB;j++)bd[j]+=bb[b][j];cnt++}
    for(let j=0;j<NB;j++)bd[j]/=(cnt||1);feats.push({c,bd})}
  const bm=new Float64Array(NB),bs=new Float64Array(NB);
  for(let j=0;j<NB;j++){const col=feats.map(f=>f.bd[j]);bm[j]=mean(col);bs[j]=std(col)||1}
  const vec=feats.map(f=>{
    let cn=0;for(let j=0;j<12;j++)cn+=f.c[j]*f.c[j];cn=Math.sqrt(cn)||1;
    const z=new Float64Array(NB);let zn=0;for(let j=0;j<NB;j++){z[j]=(f.bd[j]-bm[j])/bs[j];zn+=z[j]*z[j]}zn=Math.sqrt(zn)||1;
    const v=new Float64Array(12+NB);for(let j=0;j<12;j++)v[j]=0.8*f.c[j]/cn;for(let j=0;j<NB;j++)v[12+j]=0.6*z[j]/zn;return v});
  const sim=new Float32Array(nb*nb);
  for(let i=0;i<nb;i++)for(let j=i;j<nb;j++){let d=0;for(let k=0;k<vec[i].length;k++)d+=vec[i][k]*vec[j][k];sim[i*nb+j]=sim[j*nb+i]=d}
  const K=Math.max(2,Math.min(6,Math.floor(nb/6)));
  const novel=new Float64Array(nb);
  for(let i=2;i<nb-1;i++){let s=0;for(let u=-K;u<K;u++)for(let v=-K;v<K;v++){const a=i+u,c=i+v;if(a<0||c<0||a>=nb||c>=nb)continue;
    const sg=((u<0)===(v<0))?1:-1,g=Math.exp(-((u+.5)*(u+.5)+(v+.5)*(v+.5))/(2*(K/2)*(K/2)));s+=sg*g*sim[a*nb+c]}novel[i]=s}
  const inner=Array.from(novel.slice(2,nb-1)),nm=mean(inner),ns=std(inner);
  let peaks=[];
  for(let i=2;i<nb-1;i++){if(novel[i]<nm+0.5*ns)continue;let ok=true;for(let d=-2;d<=2;d++){const j=i+d;if(j>=2&&j<nb-1&&j!==i&&novel[j]>novel[i])ok=false}if(ok)peaks.push(i)}
  peaks=peaks.map(p=>{const r=Math.round(p/4)*4;return (Math.abs(r-p)<=1&&r>1&&r<nb-1)?r:p});
  let bset=Array.from(new Set(peaks)).sort((a,b)=>a-b);
  const bounds=[0,...bset,nb];
  let segs=[];for(let i=0;i<bounds.length-1;i++)if(bounds[i+1]>bounds[i])segs.push([bounds[i],bounds[i+1]]);
  for(let guard=0;guard<50;guard++){const si=segs.findIndex(s=>s[1]-s[0]<3);if(si<0||segs.length<2)break;
    if(si>0){segs[si-1][1]=segs[si][1];segs.splice(si,1)}else{segs[1][0]=segs[0][0];segs.splice(0,1)}}
  /* cluster */
  const off=[];for(let i=0;i<nb;i++)for(let j=0;j<i;j++)off.push(sim[i*nb+j]);
  const thr=Math.max(0.7,Math.min(0.9,mean(off)+1.2*std(off)));
  const segSim=(a,b)=>{const la=a[1]-a[0],lb=b[1]-b[0],L=Math.min(la,lb);let s=0;for(let u=0;u<L;u++)s+=sim[(a[0]+u)*nb+(b[0]+u)];s/=L;const r=Math.min(la,lb)/Math.max(la,lb);return r<0.6?s*0.85:s};
  const clusters=[];const segCl=[];
  segs.forEach((sg,i)=>{let bc_=-1,bv=-1;clusters.forEach((cl,ci)=>{const v=mean(cl.map(j=>segSim(sg,segs[j])));if(v>bv){bv=v;bc_=ci}});
    if(bc_>=0&&bv>=thr){clusters[bc_].push(i);segCl.push(bc_)}else{clusters.push([i]);segCl.push(clusters.length-1)}});
  const segE=segs.map(s=>mean(bars.slice(s[0],s[1]).map(b=>b.energy)));
  const clE=clusters.map(cl=>mean(cl.map(i=>segE[i])));
  const rep=clusters.map((c,i)=>i).filter(i=>clusters[i].length>=2).sort((a,b)=>clusters[a][0]-clusters[b][0]);
  const names={};
  if(rep.length===1){const e=clE[rep[0]],all=mean(segE);names[rep[0]]=e>=all?'Chorus':'Verse'}
  else if(rep.length>=2){
    let ch=rep[0];rep.forEach(i=>{if(clE[i]>clE[ch])ch=i});names[ch]='Chorus';
    const others=rep.filter(i=>i!==ch);names[others[0]]='Verse';
    others.slice(1).forEach((i,k)=>{const pre=clusters[i].some(si=>segCl[si+1]===ch);names[i]=pre?'Pre-Chorus':'Part '+String.fromCharCode(67+k)});
  }
  const chE=Object.keys(names).filter(k=>names[k]==='Chorus').map(k=>clE[k])[0]||mean(segE);
  clusters.forEach((cl,ci)=>{if(names[ci])return;const si=cl[0];const len=segs[si][1]-segs[si][0];
    if(si===0&&len<=8)names[ci]='Intro';
    else if(si===segs.length-1&&len<=8)names[ci]='Outro';
    else if(si>0&&si<segs.length-1)names[ci]=clE[ci]>=chE*0.95?'Solo':'Bridge';
    else names[ci]='Section '+String.fromCharCode(65+ci)});
  const cnt={},tot={};clusters.forEach((cl,ci)=>tot[ci]=cl.length);
  const out=segs.map((sg,i)=>{const ci=segCl[i];cnt[ci]=(cnt[ci]||0)+1;const base=names[ci];
    return {idx:i,barStart:sg[0],barEnd:sg[1],t0:bars[sg[0]].t0,t1:bars[sg[1]-1].t1,cluster:ci,base,label:tot[ci]>1?base+' '+cnt[ci]:base,energy:segE[i],sameAs:null}});
  const firstOf={};
  out.forEach(s=>{if(firstOf[s.cluster]===undefined){firstOf[s.cluster]=s.idx;return}
    const f=out[firstOf[s.cluster]];const la=s.barEnd-s.barStart,lb=f.barEnd-f.barStart;
    if(la!==lb)return;let same=0;for(let u=0;u<la;u++)if(bars[s.barStart+u].dom.s===bars[f.barStart+u].dom.s)same++;
    if(same/la>=0.85)s.sameAs=f.idx});
  return out;
}

/* ---------- progressions ---------- */
function findProgressions(bars,sections){
  const nb=bars.length,res=[];
  const tokens=bars.map(b=>b.dom.roman);
  const secAt=i=>{for(const s of sections)if(i>=s.barStart&&i<s.barEnd)return s.label;return ''};
  const tryL=(L,minCount)=>{
    const map=new Map();
    for(let i=0;i+L<=nb;i++){const key=tokens.slice(i,i+L).join(' ');let e=map.get(key);if(!e){e={key,pos:[]};map.set(key,e)}e.pos.push(i)}
    const list=[];
    map.forEach(e=>{let last=-L;const pos=[];for(const p of e.pos)if(p>=last+L){pos.push(p);last=p}
      const toks=e.key.split(' ');if(pos.length<minCount)return;
      const distinct=new Set(toks).size;if(distinct<2)return;
      if(L>=4&&L%2===0){const h=L/2;if(toks.slice(0,h).join(' ')===toks.slice(h).join(' '))return}
      list.push({toks,pos,L})});
    return list.sort((a,b)=>b.pos.length*b.L-a.pos.length*a.L);
  };
  let cands=tryL(4,2);
  const c8=tryL(8,2).filter(c=>c.pos.length>=2).slice(0,1);
  const c2=cands.length?[]:tryL(2,3);
  cands=cands.slice(0,3).concat(c8,c2);
  const seen=new Set();
  for(const c of cands){
    const k=c.toks.join(' ');if(seen.has(k))continue;seen.add(k);
    const b0=c.pos[0];
    res.push({romans:c.toks,names:bars.slice(b0,b0+c.L).map(b=>b.dom.name),count:c.pos.length,L:c.L,first:secAt(b0)});
    if(res.length>=4)break;
  }
  if(!res.length&&nb>=2){const L=Math.min(4,nb);res.push({romans:tokens.slice(0,L),names:bars.slice(0,L).map(b=>b.dom.name),count:1,L,first:secAt(0)})}
  return res;
}

/* ---------- scales / capo ---------- */
function buildScales(key,wBeats){
  const t=key.tonic,fl=key.flats,names=pcs=>pcs.map(p=>pcName(t+p,fl));
  const wpc=new Float64Array(12);let tot=0;
  for(let s=0;s<NS;s++){if(!wBeats[s])continue;CHORD_TYPES[stType(s)].pcs.forEach(p=>{wpc[(stRoot(s)+p)%12]+=wBeats[s];tot+=wBeats[s]})}
  const cover=pcs=>{const set=new Set(pcs.map(p=>(t+p)%12));let s=0;for(let i=0;i<12;i++)if(set.has(i))s+=wpc[i];return tot?s/tot:1};
  const root=pcName(t,fl);const out=[];
  const mk=(name,key_,role)=>({name:root+' '+name,notes:names(SCALES[key_]),pcs:SCALES[key_].map(p=>(t+p)%12),root:t,role});
  if(key.mode==='minor'){
    out.push(mk('minor pentatonic','minPent','Go-to solo box: safest notes over the whole song'));
    let main='minor',lab='natural minor (Aeolian)',role='Full scale: every note that fits the chords';
    const base=cover(SCALES.minor);
    if(base<0.93){let bv=base,bk=null;for(const k of ['dorian','phrygian'])if(cover(SCALES[k])>bv+0.04){bv=cover(SCALES[k]);bk=k}
      if(bk){main=bk;lab=bk==='dorian'?'Dorian (natural 6th)':'Phrygian (flat 2nd)';role='Likely mode, based on the chords you play'}}
    out.push(mk(lab,main,role));
    out.push(mk('blues','blues','Add the flat-5 "blue note" for grit'));
  }else{
    out.push(mk('major pentatonic','majPent','Go-to solo box: sweet and safe'));
    let main='major',lab='major (Ionian)',role='Full scale: every note that fits the chords';
    const base=cover(SCALES.major);
    if(base<0.93){let bv=base,bk=null;for(const k of ['mixolydian','lydian'])if(cover(SCALES[k])>bv+0.04){bv=cover(SCALES[k]);bk=k}
      if(bk){main=bk;lab=bk==='mixolydian'?'Mixolydian (flat 7th)':'Lydian (sharp 4th)';role='Likely mode, based on the chords you play'}}
    out.push(mk(lab,main,role));
    const rt=(t+9)%12,rn=pcName(rt,useFlats(rt,'minor'));
    out.push({name:rn+' minor pentatonic',notes:SCALES.minPent.map(p=>pcName(rt+p,useFlats(rt,'minor'))),pcs:SCALES.minPent.map(p=>(rt+p)%12),root:rt,role:'Relative minor box: moody alternative over the same chords'});
  }
  return out;
}
const OPEN_SET=new Set(['C','D','E','G','A','Am','Em','Dm','E7','A7','D7','G7','C7','B7','Cmaj7','Gmaj7','Dmaj7','Amaj7','Am7','Em7','Dm7','Fmaj7','Asus2','Asus4','Dsus2','Dsus4','Esus4','Csus2','Gsus4','Cadd9']);
function suggestCapo(key,vocab){
  const score=c=>{let s=0,tot=0;for(const v of vocab){const nm=pcName(stRoot(v.s)-c,false)+CHORD_TYPES[stType(v.s)].sfx;tot+=v.beats;if(OPEN_SET.has(nm))s+=v.beats}return tot?s/tot:0};
  const base=score(0);let best=0,bv=base;
  for(let c=1;c<=7;c++){const v=score(c);if(v>bv+0.12){bv=v;best=c}}
  if(best===0)return {fret:0};
  const shape=pcName(key.tonic-best,false)+(key.mode==='minor'?'m':'');
  return {fret:best,shape,key:shape+(key.mode==='minor'?'':' major').replace('mm','m')};
}

/* ---------- licks ---------- */
function fretNotes(midis){
  const ms=midis.map(m=>{while(m>81)m-=12;while(m<40)m+=12;return m});
  const cand=ms.map(m=>{const c=[];for(let s=0;s<6;s++){const f=m-TUNING[s];if(f>=0&&f<=17)c.push({s,f})}return c});
  let prev=cand[0].map(c=>({c,cost:c.f*0.06,from:null,eff:c.f}));
  const layers=[prev];
  for(let i=1;i<cand.length;i++){
    const cur=cand[i].map(c=>{let best=1e9,bp=null,bef=0;
      for(const p of prev){const ef=c.f===0?p.eff:c.f;
        const cost=p.cost+Math.abs(ef-p.eff)+Math.abs(c.s-p.c.s)*0.45+(c.f>12?(c.f-12)*0.3:0)+c.f*0.03-(c.f===0?0.3:0);
        if(cost<best){best=cost;bp=p;bef=ef}}
      return {c,cost:best,from:bp,eff:bef}});
    layers.push(cur);prev=cur;
  }
  let end=prev[0];for(const p of prev)if(p.cost<end.cost)end=p;
  const out=[];for(let n=end;n;n=n.from)out.push(n.c);return out.reverse();
}
function motifSearch(phrases,minN,maxN,used){
  const cands=[];
  for(let n=minN;n<=maxN;n++){
    const map=new Map();
    phrases.forEach((ph,pi)=>{for(let i=0;i+n<=ph.length;i++){const key=ph.slice(i,i+n).map(x=>x.m).join(',');let e=map.get(key);if(!e){e={occ:[]};map.set(key,e)}e.occ.push({pi,i})}});
    map.forEach(e=>{
      e.occ.sort((a,b)=>a.pi-b.pi||a.i-b.i);const occ=[],lastEnd=new Map();
      for(const o of e.occ){if((lastEnd.has(o.pi)?lastEnd.get(o.pi):-1)>o.i)continue;
        const nts=phrases[o.pi].slice(o.i,o.i+n);if(used.size&&nts.some(x=>used.has(x)))continue;occ.push(o);lastEnd.set(o.pi,o.i+n)}
      if(occ.length<2)return;
      const first=phrases[occ[0].pi].slice(occ[0].i,occ[0].i+n),distinct=new Set(first.map(x=>x.m)).size;
      if(distinct<2)return;
      cands.push({n,occ,distinct,score:occ.length*Math.pow(n,1.3)*(1+0.12*Math.min(distinct,5))});
    });
  }
  return cands.sort((a,b)=>b.score-a.score);
}
function findLicks(notes,B,m,phase0,chordAt,sectionAt,beatDur){
  if(!notes.length||B.length<4)return [];
  const beatPos=t=>{let lo=0,hi=B.length-1;while(lo<hi){const mid=(lo+hi+1)>>1;if(B[mid]<=t)lo=mid;else hi=mid-1}
    const i=Math.min(lo,B.length-2);return i+(t-B[i])/(B[i+1]-B[i])};
  let ns=notes.filter(n=>n.m>=50&&n.m<=96).map(n=>{let mm=n.m;while(mm>81)mm-=12;return {m:mm,t0:n.t0,t1:n.t1,e:n.e,slot:Math.round(beatPos(n.t0)*4)}});
  const dd=[];for(const n of ns){if(dd.length&&n.slot<=dd[dd.length-1].slot)continue;dd.push(n)}
  ns=dd;
  const phrases=[];let cur=[];
  for(let i=0;i<ns.length;i++){
    if(cur.length&&ns[i].t0-cur[cur.length-1].t1>0.9*beatDur){if(cur.length>=4)phrases.push(cur);cur=[]}
    cur.push(ns[i]);
  }
  if(cur.length>=4)phrases.push(cur);
  const used=new Set(),licks=[];
  const slotDur=beatDur/4,med=a=>median(a);
  for(let k=0;k<3;k++){
    const c=motifSearch(phrases,4,10,used);if(!c.length)break;
    const best=c[0],n=best.n;
    const occN=best.occ.map(o=>phrases[o.pi].slice(o.i,o.i+n));
    occN.forEach(a=>a.forEach(x=>used.add(x)));
    let rep=occN[0],rv=-1;for(const a of occN){const v=mean(a.map(x=>x.e));if(v>rv){rv=v;rep=a}}
    const ioi=[];for(let j=0;j<n-1;j++)ioi.push(Math.max(1,Math.min(8,Math.round(med(occN.map(a=>a[j+1].slot-a[j].slot))))));
    const lastD=Math.max(1,Math.min(8,Math.round(med(occN.map(a=>(a[n-1].t1-a[n-1].t0)/slotDur)))));
    const L=m*4,off=(((rep[0].slot-phase0*4)%L)+L)%L;
    const out=[];let s=0;
    for(let j=0;j<n;j++){out.push({m:rep[j].m,slot:s,dur:j<n-1?ioi[j]:lastD});if(j<n-1)s+=ioi[j]}
    const span=off+s+lastD;let bars=Math.ceil(span/L);
    let keep=out;if(bars>2){bars=2;keep=out.filter(x=>off+x.slot<2*L)}
    if(keep.length<3)continue;
    const times=occN.map(a=>a[0].t0);
    licks.push({notes:keep,offset:off,bars,count:occN.length,times,chord:chordAt(rep[0].t0),section:sectionAt(rep[0].t0),fret:fretNotes(keep.map(x=>x.m)),kind:'riff'});
  }
  if(!licks.length){
    let bp=null,bv=-1;for(const p of phrases){const v=p.length>=5?mean(p.map(x=>x.e))*Math.min(p.length,10):0;if(v>bv){bv=v;bp=p}}
    if(bp){const a=bp.slice(0,8),L=m*4,off=(((a[0].slot-phase0*4)%L)+L)%L;
      const out=a.map((x,j)=>({m:x.m,slot:x.slot-a[0].slot,dur:j<a.length-1?Math.max(1,Math.min(8,a[j+1].slot-x.slot)):2}));
      const span=off+out[out.length-1].slot+out[out.length-1].dur,bars=Math.min(2,Math.ceil(span/L));
      const keep=out.filter(x=>off+x.slot<2*L);
      if(keep.length>=3)licks.push({notes:keep,offset:off,bars,count:1,times:[a[0].t0],chord:chordAt(a[0].t0),section:sectionAt(a[0].t0),fret:fretNotes(keep.map(x=>x.m)),kind:'phrase'});}
  }
  return licks;
}

root.FakeEngine={SR,TUNING,NOTE_SHARP,NOTE_FLAT,CHORD_TYPES,SCALES,pcName,chordName,closestBar,analyzeAudio,trackPitch,buildSong,fretNotes,stRoot,stType};
})(typeof window!=='undefined'?window:globalThis);
